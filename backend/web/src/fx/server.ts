import express from 'express';
import { createHash } from 'crypto';
import {
    buildContestEmbedHtml,
    buildNotFoundHtml,
    buildProblemEmbedHtml,
    buildSimpleNotFoundHtml,
    buildSubmissionEmbedHtml,
    buildUserEmbedHtml,
    type UserEmbedData,
} from './embedHtml';
import { getUserEmbedData } from './userData';
import { getUserActivityData } from './userActivity';
import { buildUserCardSVG, OG_CARD_HEIGHT, OG_CARD_WIDTH } from './userCard';
import { buildSubmissionCardSVG } from './submissionCard';
import { getSubmissionEmbedData } from './submissionData';
import { buildContestCardSVG } from './contestCard';
import { getContestEmbedData } from './contestData';
import { buildProblemCardSVG } from './problemCard';
import { getProblemEmbedData } from './problemData';
import { isBrowser } from './utils';
import { rasterizeSvgToPng } from '../utils/images/rasterizeSvg';

const HTML_CACHE_CONTROL = 'public, max-age=300';
const IMAGE_CACHE_CONTROL = 'public, max-age=3600';
// プロセス起動ごとに変えることで、デプロイ後の画像デザイン変更もDiscordの画像キャッシュを避ける
const PROCESS_IMAGE_VERSION = Date.now().toString(36);
/** カードのTTL。提出は不変なので長め、統計系は中程度、ユーザーは短め */
const CARD_CACHE_TTL_USER_MS = 10 * 60 * 1000;
const CARD_CACHE_TTL_STATS_MS = 60 * 60 * 1000;
const CARD_CACHE_TTL_SUBMISSION_MS = 6 * 60 * 60 * 1000;

function getCardCacheTTL(cacheKey: string): number {
    if (cacheKey.startsWith('sub:')) return CARD_CACHE_TTL_SUBMISSION_MS;
    if (cacheKey.startsWith('user:')) return CARD_CACHE_TTL_USER_MS;
    return CARD_CACHE_TTL_STATS_MS;
}

/** 画像内容や世代が変わったときにog:image URLを変えるための短いハッシュ。Discordは画像URL単位で強くキャッシュする */
function getCardContentVersion(payload: unknown): string {
    const json = JSON.stringify(payload, (_key, value) => (typeof value === 'bigint' ? value.toString() : value));
    return createHash('sha256').update(PROCESS_IMAGE_VERSION).update('\0').update(json).digest('hex').slice(0, 16);
}

function appendImageVersion(imageUrl: string, version: string): string {
    return `${imageUrl}${imageUrl.includes('?') ? '&' : '?'}v=${version}`;
}

function versionedCacheKey(kind: string, id: string, version: string): string {
    return `${kind}:${id}:${version}`;
}

function getUserImageVersion(user: UserEmbedData, ratingType: 'algorithm' | 'heuristic'): string {
    // 草・言語割合はactivity cacheの更新で変わるので、ユーザーカードのTTL単位でも世代を変える
    return getCardContentVersion({
        kind: 'user',
        user,
        ratingType,
        activityBucket: Math.floor(Date.now() / CARD_CACHE_TTL_USER_MS),
    });
}

interface CardCacheEntry {
    svg: string;
    createdAt: number;
    pngPromise?: Promise<Buffer>;
}
const cardCache = new Map<string, CardCacheEntry>();

function getCachedCard(key: string): CardCacheEntry | null {
    const entry = cardCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.createdAt > getCardCacheTTL(key)) {
        cardCache.delete(key);
        return null;
    }
    return entry;
}

function setCachedCard(key: string, entry: CardCacheEntry): void {
    // 上限を設けてメモリ使いすぎを防ぐ (先頭から捨てる簡易FIFO)
    if (cardCache.size >= 200) {
        const oldest = cardCache.keys().next().value;
        if (oldest !== undefined) cardCache.delete(oldest);
    }
    cardCache.set(key, entry);
}

function getMainSiteUrl(): string | null {
    const value = process.env.MAIN_SITE_URL || '';
    return value ? value.replace(/\/+$/, '') : null;
}

function getSiteName(): string {
    return process.env.FX_SITE_NAME || 'fxatcoder.jp';
}

/** 外部向けの絶対URL原点。FX_BASE_URL があればそちらを優先する (proxy経由でHost/protoが壊れる環境向け) */
function getRequestOrigin(req: express.Request): string {
    const baseUrl = (process.env.FX_BASE_URL || '').replace(/\/+$/, '');
    if (baseUrl) return baseUrl;
    return `${req.protocol}://${req.get('host')}`;
}

function wantsHeuristic(req: express.Request): boolean {
    return req.query.type === 'heuristic' || req.query.isHeuristic === 'true';
}

/** 表示に使うレーティング種別。明示指定が無ければ、algo未レートのAHC専ユーザーはheuristicに倒す */
function resolveRatingType(req: express.Request, user: { algoRating: number; heuristicRating: number }): 'algorithm' | 'heuristic' {
    if (wantsHeuristic(req)) return 'heuristic';
    if (user.algoRating < 0 && user.heuristicRating >= 0) return 'heuristic';
    return 'algorithm';
}

/** 生成中のPromiseを保持し、同じカードへの同時リクエストで二重生成しないようにする */
const inflightCards = new Map<string, Promise<CardCacheEntry>>();

async function generateCard(cacheKey: string, buildSVG: () => Promise<string> | string): Promise<CardCacheEntry> {
    const cached = getCachedCard(cacheKey);
    if (cached) return cached;

    let inflight = inflightCards.get(cacheKey);
    if (!inflight) {
        inflight = (async () => {
            const startedAt = process.hrtime.bigint();
            const svg = await buildSVG();
            const entry: CardCacheEntry = { svg, createdAt: Date.now() };
            setCachedCard(cacheKey, entry);
            const svgMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
            console.log(`[fx] generated card SVG ${cacheKey}: ${svgMs.toFixed(0)}ms`);
            return entry;
        })();
        inflightCards.set(cacheKey, inflight);
        // 完了/失敗後にエントリを外す (失敗時は次回リクエストで再生成される)
        inflight.catch(() => undefined).finally(() => inflightCards.delete(cacheKey));
    }
    return inflight;
}

function getCardPng(cacheKey: string, card: CardCacheEntry): Promise<Buffer> {
    if (!card.pngPromise) {
        const startedAt = process.hrtime.bigint();
        card.pngPromise = rasterizeSvgToPng(card.svg)
            .then((png) => {
                const rasterMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
                console.log(`[fx] rasterized card ${cacheKey}: ${rasterMs.toFixed(0)}ms`);
                return png;
            })
            .catch((error) => {
                card.pngPromise = undefined;
                throw error;
            });
    }
    return card.pngPromise;
}

/** キャッシュを温めるためにバックグラウンドで生成だけ行う (Embed HTML応答時に先行実行する) */
function prewarmCard(cacheKey: string, buildSVG: () => Promise<string> | string): void {
    generateCard(cacheKey, buildSVG)
        .then((card) => getCardPng(cacheKey, card))
        .catch((error) => console.error(`[fx] prewarm failed for ${cacheKey}:`, error));
}

/** SVGをキャッシュ付きでPNG/SVGとして返す共通処理。buildSVG はキャッシュミス時だけ呼ばれる */
async function respondWithCard(req: express.Request, res: express.Response, cacheKey: string, buildSVG: () => Promise<string> | string): Promise<void> {
    const card = await generateCard(cacheKey, buildSVG);

    res.setHeader('Cache-Control', IMAGE_CACHE_CONTROL);
    if (req.path.endsWith('.svg')) {
        res.type('image/svg+xml').send(card.svg);
        return;
    }
    res.type('image/png').send(await getCardPng(cacheKey, card));
}


/** ユーザーカードSVGをグラフ・AC草・言語割合込みで生成する。生成に失敗した要素は省略する */
async function buildUserCardWithGraph(user: Parameters<typeof buildUserCardSVG>[0], ratingType: 'algorithm' | 'heuristic'): Promise<string> {
    const activityPromise = getUserActivityData(user.id).catch((error) => {
        console.error(`[fx] activity aggregation failed for ${user.name}, falling back to card without activity:`, error);
        return null;
    });

    let graphSVG: string | null = null;
    try {
        // canvas (TextMeasurer) 依存を遅延ロードし、画像以外のルートは canvas 無しでも動くようにする
        const { getHistoryImage } = await import('../routers/api/images/history');
        graphSVG = await getHistoryImage(user.name, ratingType === 'heuristic');
    } catch (error) {
        console.error(`[fx] graph generation failed for ${user.name}, falling back to card without graph:`, error);
    }

    return buildUserCardSVG(user, {
        graphSVG,
        ratingType,
        activity: await activityPromise,
        siteName: getSiteName(),
    });
}

export function createFxServer() {
    const app = express();
    app.set('trust proxy', true);
    app.disable('x-powered-by');

    app.get('/healthz', (req, res) => {
        res.type('text/plain').send('ok');
    });

    app.get('/', (req, res) => {
        const mainSiteUrl = getMainSiteUrl();
        if (mainSiteUrl) {
            res.redirect(302, mainSiteUrl);
            return;
        }
        res.type('text/plain').send(`${getSiteName()} — rich embeds for AtCoder. Replace atcoder.jp with ${getSiteName()} in /users, /contests URLs.\n`);
    });

    /* ───────────────────────── user ───────────────────────── */

    app.get(['/users/:userid/card.png', '/users/:userid/card.svg'], async (req, res) => {
        const { userid } = req.params;
        try {
            const user = await getUserEmbedData(userid);
            if (!user) {
                res.status(404).type('text/plain').send('user not found');
                return;
            }
            const ratingType = resolveRatingType(req, user);
            const imageVersion = getUserImageVersion(user, ratingType);
            await respondWithCard(req, res, versionedCacheKey('user', `${user.name}:${ratingType}`, imageVersion), () =>
                buildUserCardWithGraph(user, ratingType),
            );
        } catch (error) {
            console.error(`[fx] failed to generate card for ${userid}:`, error);
            if (!res.headersSent) {
                res.status(500).type('text/plain').send('failed to generate card');
            }
        }
    });

    app.get('/users/:userid', async (req, res) => {
        const { userid } = req.params;
        try {
            const user = await getUserEmbedData(userid);
            if (!user) {
                res.status(404).type('html').send(buildNotFoundHtml(userid, getSiteName()));
                return;
            }

            // 通常ブラウザは atcoder.jp のユーザーページへリダイレクト、クローラー等には埋め込み用HTMLを返す
            const atcoderUserUrl = `https://atcoder.jp/users/${encodeURIComponent(user.name)}`;
            if (isBrowser(req.get('user-agent'))) {
                res.redirect(302, atcoderUserUrl);
                return;
            }

            const origin = getRequestOrigin(req);
            const typeSuffix = wantsHeuristic(req) ? '?type=heuristic' : '';
            const canonicalUrl = `${origin}/users/${encodeURIComponent(user.name)}${typeSuffix}`;
            const ratingType = resolveRatingType(req, user);
            const imageVersion = getUserImageVersion(user, ratingType);
            const imageUrl = appendImageVersion(`${origin}/users/${encodeURIComponent(user.name)}/card.png${typeSuffix}`, imageVersion);

            // クローラーはHTML取得直後にog:imageを取りに来るので、先行してカード生成を開始する
            prewarmCard(versionedCacheKey('user', `${user.name}:${ratingType}`, imageVersion), () => buildUserCardWithGraph(user, ratingType));

            res.setHeader('Cache-Control', HTML_CACHE_CONTROL);
            res.type('html').send(
                buildUserEmbedHtml(user, {
                    canonicalUrl,
                    imageUrl,
                    atcoderUserUrl,
                    siteName: getSiteName(),
                    ratingType,
                }),
            );
        } catch (error) {
            console.error(`[fx] failed to render embed for ${userid}:`, error);
            if (!res.headersSent) {
                res.status(500).type('text/plain').send('internal server error');
            }
        }
    });

    /* ───────────────────────── contest ───────────────────────── */

    app.get(['/contests/:contestid/card.png', '/contests/:contestid/card.svg'], async (req, res) => {
        const { contestid } = req.params;
        try {
            const contest = await getContestEmbedData(contestid);
            if (!contest) {
                res.status(404).type('text/plain').send('contest not found');
                return;
            }
            const imageVersion = getCardContentVersion({ kind: 'contest', contest });
            await respondWithCard(req, res, versionedCacheKey('contest', contest.contestId, imageVersion), () =>
                buildContestCardSVG(contest, { siteName: getSiteName() }),
            );
        } catch (error) {
            console.error(`[fx] failed to generate contest card for ${contestid}:`, error);
            if (!res.headersSent) {
                res.status(500).type('text/plain').send('failed to generate card');
            }
        }
    });

    app.get('/contests/:contestid', async (req, res) => {
        const { contestid } = req.params;
        try {
            const contest = await getContestEmbedData(contestid);
            if (!contest) {
                res.status(404).type('html').send(buildSimpleNotFoundHtml('Contest', contestid, getSiteName()));
                return;
            }

            const atcoderUrl = `https://atcoder.jp/contests/${encodeURIComponent(contest.contestId)}`;
            if (isBrowser(req.get('user-agent'))) {
                res.redirect(302, atcoderUrl);
                return;
            }

            const origin = getRequestOrigin(req);
            const imageVersion = getCardContentVersion({ kind: 'contest', contest });
            prewarmCard(versionedCacheKey('contest', contest.contestId, imageVersion), () => buildContestCardSVG(contest, { siteName: getSiteName() }));

            res.setHeader('Cache-Control', HTML_CACHE_CONTROL);
            res.type('html').send(
                buildContestEmbedHtml(contest, {
                    canonicalUrl: `${origin}/contests/${encodeURIComponent(contest.contestId)}`,
                    imageUrl: appendImageVersion(`${origin}/contests/${encodeURIComponent(contest.contestId)}/card.png`, imageVersion),
                    atcoderUrl,
                    siteName: getSiteName(),
                }),
            );
        } catch (error) {
            console.error(`[fx] failed to render contest embed for ${contestid}:`, error);
            if (!res.headersSent) {
                res.status(500).type('text/plain').send('internal server error');
            }
        }
    });

    /* ───────────────────────── problem ───────────────────────── */

    app.get(['/contests/:contestid/tasks/:task/card.png', '/contests/:contestid/tasks/:task/card.svg'], async (req, res) => {
        const { contestid, task } = req.params;
        try {
            const problem = await getProblemEmbedData(contestid, task);
            if (!problem) {
                res.status(404).type('text/plain').send('problem not found');
                return;
            }
            const imageVersion = getCardContentVersion({ kind: 'problem', problem });
            await respondWithCard(req, res, versionedCacheKey('problem', `${problem.contestId}:${problem.taskId}`, imageVersion), () =>
                buildProblemCardSVG(problem, { siteName: getSiteName() }),
            );
        } catch (error) {
            console.error(`[fx] failed to generate problem card for ${contestid}/${task}:`, error);
            if (!res.headersSent) {
                res.status(500).type('text/plain').send('failed to generate card');
            }
        }
    });

    app.get('/contests/:contestid/tasks/:task', async (req, res) => {
        const { contestid, task } = req.params;
        try {
            const problem = await getProblemEmbedData(contestid, task);
            if (!problem) {
                res.status(404).type('html').send(buildSimpleNotFoundHtml('Problem', task, getSiteName()));
                return;
            }

            const atcoderUrl = `https://atcoder.jp/contests/${encodeURIComponent(problem.contestId)}/tasks/${encodeURIComponent(problem.taskId)}`;
            if (isBrowser(req.get('user-agent'))) {
                res.redirect(302, atcoderUrl);
                return;
            }

            const origin = getRequestOrigin(req);
            const basePath = `/contests/${encodeURIComponent(problem.contestId)}/tasks/${encodeURIComponent(problem.taskId)}`;
            const imageVersion = getCardContentVersion({ kind: 'problem', problem });
            prewarmCard(versionedCacheKey('problem', `${problem.contestId}:${problem.taskId}`, imageVersion), () =>
                buildProblemCardSVG(problem, { siteName: getSiteName() }),
            );

            res.setHeader('Cache-Control', HTML_CACHE_CONTROL);
            res.type('html').send(
                buildProblemEmbedHtml(problem, {
                    canonicalUrl: `${origin}${basePath}`,
                    imageUrl: appendImageVersion(`${origin}${basePath}/card.png`, imageVersion),
                    atcoderUrl,
                    siteName: getSiteName(),
                }),
            );
        } catch (error) {
            console.error(`[fx] failed to render problem embed for ${contestid}/${task}:`, error);
            if (!res.headersSent) {
                res.status(500).type('text/plain').send('internal server error');
            }
        }
    });

    /* ───────────────────────── submission ───────────────────────── */

    app.get(['/contests/:contestid/submissions/:submissionid/card.png', '/contests/:contestid/submissions/:submissionid/card.svg'], async (req, res) => {
        const { contestid, submissionid } = req.params;
        try {
            const submission = await getSubmissionEmbedData(contestid, submissionid);
            // 提出IDはグローバルユニークだが、URLのコンテストと一致しない場合は不正なURLとして404にする
            if (!submission || submission.contestId !== contestid) {
                res.status(404).type('text/plain').send('submission not found');
                return;
            }
            const imageVersion = getCardContentVersion({ kind: 'submission', submission });
            await respondWithCard(req, res, versionedCacheKey('sub', submission.submissionId, imageVersion), () =>
                buildSubmissionCardSVG(submission, { siteName: getSiteName() }),
            );
        } catch (error) {
            console.error(`[fx] failed to generate submission card for ${submissionid}:`, error);
            if (!res.headersSent) {
                res.status(500).type('text/plain').send('failed to generate card');
            }
        }
    });

    app.get('/contests/:contestid/submissions/:submissionid', async (req, res) => {
        const { contestid, submissionid } = req.params;
        try {
            const submission = await getSubmissionEmbedData(contestid, submissionid);
            if (!submission || submission.contestId !== contestid) {
                res.status(404).type('html').send(buildSimpleNotFoundHtml('Submission', submissionid, getSiteName()));
                return;
            }

            // 提出の正規コンテンツは atcoder.jp 側にあるので、ブラウザは常にそちらへリダイレクトする
            const atcoderUrl = `https://atcoder.jp/contests/${encodeURIComponent(submission.contestId)}/submissions/${submission.submissionId}`;
            if (isBrowser(req.get('user-agent'))) {
                res.redirect(302, atcoderUrl);
                return;
            }

            const origin = getRequestOrigin(req);
            const basePath = `/contests/${encodeURIComponent(submission.contestId)}/submissions/${submission.submissionId}`;
            const imageVersion = getCardContentVersion({ kind: 'submission', submission });
            prewarmCard(versionedCacheKey('sub', submission.submissionId, imageVersion), () => buildSubmissionCardSVG(submission, { siteName: getSiteName() }));

            res.setHeader('Cache-Control', HTML_CACHE_CONTROL);
            res.type('html').send(
                buildSubmissionEmbedHtml(submission, {
                    canonicalUrl: `${origin}${basePath}`,
                    imageUrl: appendImageVersion(`${origin}${basePath}/card.png`, imageVersion),
                    atcoderUrl,
                    siteName: getSiteName(),
                }),
            );
        } catch (error) {
            console.error(`[fx] failed to render submission embed for ${submissionid}:`, error);
            if (!res.headersSent) {
                res.status(500).type('text/plain').send('internal server error');
            }
        }
    });

    app.use((req, res) => {
        res.status(404).type('text/plain').send('not found');
    });

    return app;
}

/** fxatcoder.jp 用のEmbedサーバーを指定ポートで起動する */
export function startFxServer(port: number): void {
    const app = createFxServer();
    app.listen(port, () => {
        console.log(`fx embed server is running at http://localhost:${port} (card: ${OG_CARD_WIDTH}x${OG_CARD_HEIGHT})`);
    });
}
