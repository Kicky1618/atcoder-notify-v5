import express from 'express';
import sharp from 'sharp';
import { buildNotFoundHtml, buildSubmissionEmbedHtml, buildSubmissionNotFoundHtml, buildUserEmbedHtml } from './embedHtml';
import { getUserEmbedData } from './userData';
import { buildUserCardSVG, OG_CARD_HEIGHT, OG_CARD_WIDTH } from './userCard';
import { buildSubmissionCardSVG } from './submissionCard';
import { getSubmissionEmbedData } from './submissionData';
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
        res.type('text/plain').send(`${getSiteName()} — rich embeds for AtCoder users. Try /user/<username>\n`);
    });

    app.get(['/user/:userid/card.png', '/user/:userid/card.svg'], async (req, res) => {
        const { userid } = req.params;
        try {
            const user = await getUserEmbedData(userid);
            if (!user) {
                res.status(404).type('text/plain').send('user not found');
                return;
            }
            const ratingType = resolveRatingType(req, user);
            const cacheKey = `${user.name}:${ratingType}`;
            let card = getCachedCard(cacheKey);
            if (!card) {
                const isHeuristic = ratingType === 'heuristic';
                // canvas (TextMeasurer) 依存を遅延ロードし、画像以外のルートは canvas 無しでも動くようにする
                const { getUserRatingImage } = await import('../routers/api/images/history');
                const graphSVG = await getUserRatingImage(user.name, isHeuristic);
                const svg = buildUserCardSVG(user, {
                    graphSVG,
                    ratingType,
                    siteName: getSiteName(),
                });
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
        } catch (error) {
            console.error(`[fx] failed to generate card for ${userid}:`, error);
            if (!res.headersSent) {
                res.status(500).type('text/plain').send('failed to generate card');
            }
        }
    });

    app.get(['/submission/:id/card.png', '/submission/:id/card.svg'], async (req, res) => {
        const { id } = req.params;
        try {
            const submission = await getSubmissionEmbedData(id);
            if (!submission) {
                res.status(404).type('text/plain').send('submission not found');
                return;
            }

            // submissionカードはcanvas非依存なのでキャッシュせず毎回生成しても軽いが、共通仕組みを使う
            const cacheKey = `sub:${submission.submissionId}`;
            let card = getCachedCard(cacheKey);
            if (!card) {
                const svg = buildSubmissionCardSVG(submission, { siteName: getSiteName() });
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
        } catch (error) {
            console.error(`[fx] failed to generate submission card for ${id}:`, error);
            if (!res.headersSent) {
                res.status(500).type('text/plain').send('failed to generate card');
            }
        }
    });

    app.get('/submission/:id', async (req, res) => {
        const { id } = req.params;
        try {
            const submission = await getSubmissionEmbedData(id);
            if (!submission) {
                res.status(404).type('html').send(buildSubmissionNotFoundHtml(id, getSiteName()));
                return;
            }

            // 提出の正規コンテンツは atcoder.jp 側にあるので、ブラウザは常にそちらへリダイレクトする
            const atcoderUrl = `https://atcoder.jp/contests/${encodeURIComponent(submission.contestId)}/submissions/${submission.submissionId}`;
            const userAgent = req.get('user-agent');
            if (isBrowser(userAgent)) {
                res.redirect(302, atcoderUrl);
                return;
            }

            const origin = getRequestOrigin(req);
            const canonicalUrl = `${origin}/submission/${submission.submissionId}`;
            const imageUrl = `${origin}/submission/${submission.submissionId}/card.png`;

            res.setHeader('Cache-Control', HTML_CACHE_CONTROL);
            res.type('html').send(
                buildSubmissionEmbedHtml(submission, {
                    canonicalUrl,
                    imageUrl,
                    atcoderUrl,
                    siteName: getSiteName(),
                }),
            );
        } catch (error) {
            console.error(`[fx] failed to render submission embed for ${id}:`, error);
            if (!res.headersSent) {
                res.status(500).type('text/plain').send('internal server error');
            }
        }
    });

    app.get('/user/:userid', async (req, res) => {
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
            const canonicalUrl = `${origin}/user/${encodeURIComponent(user.name)}${typeSuffix}`;
            const imageUrl = `${origin}/user/${encodeURIComponent(user.name)}/card.png${typeSuffix}`;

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
