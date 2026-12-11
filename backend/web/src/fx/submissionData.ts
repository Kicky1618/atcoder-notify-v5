import { Database } from '../database';

export interface SubmissionEmbedData {
    submissionId: string;
    status: string;
    datetime: Date;
    language: string;
    score: number;
    codeLength: number;
    /** 実行時間 ms。-1 は不明 */
    time: number;
    /** メモリ KB。-1 は不明 */
    memory: number;
    taskId: string;
    contestId: string;
    contestTitle: string;
    userName: string;
    userAlgoRating: number;
}

function getScrapingServiceUrl(): string {
    return `http://${process.env.PROXY_HOST || 'localhost'}:${process.env.PROXY_PORT || '4082'}`;
}

const inflightScrapes = new Map<string, Promise<boolean>>();
const negativeScrapeCache = new Map<string, number>();
const NEGATIVE_SCRAPE_CACHE_TTL_MS = 2 * 60 * 1000;

/** scrapingサービスに1件取得を依頼する。DB保存自体はサービス側で行う */
function scrapeSubmissionIntoDatabase(contestId: string, submissionId: string): Promise<boolean> {
    const key = `${contestId}/${submissionId}`;
    const negativeCachedAt = negativeScrapeCache.get(key);
    if (negativeCachedAt !== undefined) {
        if (Date.now() - negativeCachedAt < NEGATIVE_SCRAPE_CACHE_TTL_MS) return Promise.resolve(false);
        negativeScrapeCache.delete(key);
    }

    const existing = inflightScrapes.get(key);
    if (existing) return existing;

    const inflight = (async () => {
        try {
            const response = await fetch(
                `${getScrapingServiceUrl()}/scrape/submissions/${encodeURIComponent(contestId)}/${encodeURIComponent(submissionId)}`,
                { method: 'POST', signal: AbortSignal.timeout(15000) },
            );
            if (response.status === 404) {
                negativeScrapeCache.set(key, Date.now());
                return false;
            }
            await response.text();
            return response.ok;
        } catch (error) {
            console.warn(`[fx] failed to scrape submission ${key}:`, error);
            return false;
        }
    })();

    inflightScrapes.set(key, inflight);
    inflight.finally(() => inflightScrapes.delete(key));
    return inflight;
}

async function findSubmissionEmbedData(bigintId: bigint): Promise<SubmissionEmbedData | null> {
    const db = Database.getDatabase();
    const submission = await db.submissions.findUnique({
        where: { submissionId: bigintId },
        select: {
            submissionId: true,
            status: true,
            datetime: true,
            language: true,
            score: true,
            codeLength: true,
            time: true,
            memory: true,
            task: { select: { taskid: true, contest: { select: { id: true, title: true } } } },
            user: { select: { name: true, algoRating: true } },
        },
    });
    if (!submission) return null;

    return {
        submissionId: submission.submissionId.toString(),
        status: submission.status,
        datetime: submission.datetime,
        language: submission.language,
        score: submission.score,
        codeLength: submission.codeLength,
        time: submission.time,
        memory: submission.memory,
        taskId: submission.task.taskid,
        contestId: submission.task.contest.id,
        contestTitle: submission.task.contest.title,
        userName: submission.user.name,
        userAlgoRating: submission.user.algoRating,
    };
}

/** submissionId (BigInt) からEmbed用のデータを取得する。DBに無ければ scrapingサービス経由で1件だけ取得する */
export async function getSubmissionEmbedData(contestId: string, id: string): Promise<SubmissionEmbedData | null> {
    if (!/^\d+$/.test(id)) return null;
    let bigintId: bigint;
    try {
        bigintId = BigInt(id);
    } catch {
        return null;
    }

    const existing = await findSubmissionEmbedData(bigintId);
    if (existing) return existing;
    if (!(await scrapeSubmissionIntoDatabase(contestId, id))) return null;
    return findSubmissionEmbedData(bigintId);
}

/** ジャッジ結果に応じた色 (Embedのサイドバー・カードのアクセント用) */
export function getStatusColor(status: string): string {
    switch (status) {
        case 'AC':
            return '#008000';
        case 'WA':
            return '#c02020';
        case 'TLE':
        case 'MLE':
        case 'RE':
        case 'OLE':
        case 'QLE':
            return '#b06000';
        case 'CE':
        case 'IE':
            return '#404040';
        default:
            return '#808080';
    }
}
