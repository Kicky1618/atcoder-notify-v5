import express from 'express';
import sharp from 'sharp';
import { buildContestEmbedHtml, buildNotFoundHtml, buildProblemEmbedHtml, buildSimpleNotFoundHtml, buildSubmissionEmbedHtml, buildUserEmbedHtml } from './embedHtml';
import { getUserEmbedData } from './userData';
import { buildUserCardSVG, OG_CARD_HEIGHT, OG_CARD_WIDTH } from './userCard';
import { buildSubmissionCardSVG } from './submissionCard';
import { getSubmissionEmbedData } from './submissionData';
import { buildContestCardSVG } from './contestCard';
import { getContestEmbedData } from './contestData';
import { buildProblemCardSVG } from './problemCard';
import { getProblemEmbedData } from './problemData';
import { isBrowser } from './utils';

const HTML_CACHE_CONTROL = 'public, max-age=300';
const IMAGE_CACHE_CONTROL = 'public, max-age=3600';
const CARD_CACHE_TTL_MS = 10 * 60 * 1000;

interface CardCacheEntry {
    png: Buffer;
    svg: string;
    createdAt: number;
}
const cardCache = new Map<string, CardCacheEntry>();

function getCachedCard(key: string): CardCacheEntry | null {
    const entry = cardCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.createdAt > CARD_CACHE_TTL_MS) {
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

/** リクエストから外部向けの絶対URL原点を組み立てる (reverse proxy 配下を想定) */
function getRequestOrigin(req: express.Request): string {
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

/** SVGをキャッシュ付きでPNG/SVGとして返す共通処理。buildSVG はキャッシュミス時だけ呼ばれる */
async function respondWithCard(req: express.Request, res: express.Response, cacheKey: string, buildSVG: () => Promise<string> | string): Promise<void> {
    let card = getCachedCard(cacheKey);
    if (!card) {
        const svg = await buildSVG();
        const png = await sharp(Buffer.from(svg), { density: 144 }).resize(OG_CARD_WIDTH, OG_CARD_HEIGHT).png().toBuffer();
        card = { png, svg, createdAt: Date.now() };
        setCachedCard(cacheKey, card);
    }

    res.setHeader('Cache-Control', IMAGE_CACHE_CONTROL);
    if (req.path.endsWith('.svg')) {
        res.type('image/svg+xml').send(card.svg);
        return;
    }
    res.type('image/png').send(card.png);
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
            await respondWithCard(req, res, `user:${user.name}:${ratingType}`, async () => {
                const isHeuristic = ratingType === 'heuristic';
                // canvas (TextMeasurer) 依存を遅延ロードし、画像以外のルートは canvas 無しでも動くようにする
                const { getUserRatingImage } = await import('../routers/api/images/history');
                const graphSVG = await getUserRatingImage(user.name, isHeuristic);
                return buildUserCardSVG(user, {
                    graphSVG,
                    ratingType,
                    siteName: getSiteName(),
                });
            });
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

            const mainSiteUrl = getMainSiteUrl();
            const userAgent = req.get('user-agent');
            const mainSiteUserUrl = mainSiteUrl ? `${mainSiteUrl}/apps/users/?user=${encodeURIComponent(user.name)}` : null;

            // 通常ブラウザはメインサイトへリダイレクト、クローラー等には埋め込み用HTMLを返す
            if (mainSiteUserUrl && isBrowser(userAgent)) {
                res.redirect(302, mainSiteUserUrl);
                return;
            }

            const origin = getRequestOrigin(req);
            const typeSuffix = wantsHeuristic(req) ? '?type=heuristic' : '';
            const canonicalUrl = `${origin}/users/${encodeURIComponent(user.name)}${typeSuffix}`;
            const imageUrl = `${origin}/users/${encodeURIComponent(user.name)}/card.png${typeSuffix}`;

            res.setHeader('Cache-Control', HTML_CACHE_CONTROL);
            res.type('html').send(
                buildUserEmbedHtml(user, {
                    canonicalUrl,
                    imageUrl,
                    mainSiteUserUrl,
                    siteName: getSiteName(),
                    ratingType: resolveRatingType(req, user),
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
            await respondWithCard(req, res, `contest:${contest.contestId}`, () => buildContestCardSVG(contest, { siteName: getSiteName() }));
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
            res.setHeader('Cache-Control', HTML_CACHE_CONTROL);
            res.type('html').send(
                buildContestEmbedHtml(contest, {
                    canonicalUrl: `${origin}/contests/${encodeURIComponent(contest.contestId)}`,
                    imageUrl: `${origin}/contests/${encodeURIComponent(contest.contestId)}/card.png`,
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
            await respondWithCard(req, res, `problem:${problem.contestId}:${problem.taskId}`, () => buildProblemCardSVG(problem, { siteName: getSiteName() }));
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
            res.setHeader('Cache-Control', HTML_CACHE_CONTROL);
            res.type('html').send(
                buildProblemEmbedHtml(problem, {
                    canonicalUrl: `${origin}${basePath}`,
                    imageUrl: `${origin}${basePath}/card.png`,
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
            const submission = await getSubmissionEmbedData(submissionid);
            // 提出IDはグローバルユニークだが、URLのコンテストと一致しない場合は不正なURLとして404にする
            if (!submission || submission.contestId !== contestid) {
                res.status(404).type('text/plain').send('submission not found');
                return;
            }
            await respondWithCard(req, res, `sub:${submission.submissionId}`, () => buildSubmissionCardSVG(submission, { siteName: getSiteName() }));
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
            const submission = await getSubmissionEmbedData(submissionid);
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
            res.setHeader('Cache-Control', HTML_CACHE_CONTROL);
            res.type('html').send(
                buildSubmissionEmbedHtml(submission, {
                    canonicalUrl: `${origin}${basePath}`,
                    imageUrl: `${origin}${basePath}/card.png`,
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
