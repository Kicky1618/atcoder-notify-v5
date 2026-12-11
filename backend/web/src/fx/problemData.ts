import { Database } from '../database';

const PROBLEM_MODELS_URL = 'https://kenkoooo.com/atcoder/resources/problem-models.json';
const PROBLEM_MODELS_SUCCESS_TTL_MS = 60 * 60 * 1000;
const PROBLEM_MODELS_FAILURE_TTL_MS = 5 * 60 * 1000;

type ProblemModel = {
    difficulty?: number;
};

let problemModelsCache: Record<string, ProblemModel> = {};
let problemModelsCacheExpiresAt = 0;
let inflightProblemModels: Promise<Record<string, ProblemModel>> | null = null;

/** AtCoderProblemsの生difficultyを表示用にclipする */
export function clipDifficulty(difficulty: number): number {
    if (difficulty >= 400) return Math.round(difficulty);
    return Math.round(400 / Math.exp(1 - difficulty / 400));
}

async function fetchProblemModels(): Promise<Record<string, ProblemModel>> {
    if (Date.now() < problemModelsCacheExpiresAt) return problemModelsCache;
    if (inflightProblemModels) return inflightProblemModels;

    inflightProblemModels = (async () => {
        try {
            const response = await fetch(PROBLEM_MODELS_URL, { signal: AbortSignal.timeout(10000) });
            if (!response.ok) throw new Error(`problem models request returned ${response.status}`);
            const value = await response.json();
            if (value && typeof value === 'object') {
                problemModelsCache = value as Record<string, ProblemModel>;
            }
            problemModelsCacheExpiresAt = Date.now() + PROBLEM_MODELS_SUCCESS_TTL_MS;
        } catch (error) {
            console.warn('[fx] failed to fetch AtCoderProblems problem models:', error);
            problemModelsCacheExpiresAt = Date.now() + PROBLEM_MODELS_FAILURE_TTL_MS;
        }
        return problemModelsCache;
    })();

    inflightProblemModels.finally(() => {
        inflightProblemModels = null;
    });
    return inflightProblemModels;
}

async function getProblemDifficulty(taskId: string): Promise<number | null> {
    const models = await fetchProblemModels();
    const difficulty = models[taskId]?.difficulty;
    if (typeof difficulty !== 'number' || !Number.isFinite(difficulty)) return null;
    return clipDifficulty(difficulty);
}

export interface ProblemEmbedData {
    taskId: string;
    contestId: string;
    contestTitle: string;
    submissionCount: number;
    acCount: number;
    /** ACしたユニークユーザー数 */
    acUserCount: number;
    /** AC率 (0-100)。提出0ならnull */
    acRate: number | null;
    /** 最速ACの実行時間 ms。不明ならnull */
    fastestAcTime: number | null;
    /** 最短ACのコード長 byte。不明ならnull */
    shortestAcLength: number | null;
    /** AtCoderProblemsのclip済みdifficulty。不明ならnull */
    difficulty: number | null;
}

/** 問題Embed用のデータを取得する。contestId と taskId (例: abc300 / abc300_a) を指定する */
export async function getProblemEmbedData(contestId: string, taskId: string): Promise<ProblemEmbedData | null> {
    const db = Database.getDatabase();
    const task = await db.tasks.findFirst({
        where: { taskid: taskId, contestid: contestId },
        select: { id: true, taskid: true, contestid: true, contest: { select: { title: true } } },
    });
    if (!task) return null;

    // 5分割だと同じ行群を5回スキャンするので、1クエリにまとめる
    const statsPromise = db.$queryRaw<Array<{ total: bigint; ac: bigint | null; acUsers: bigint; fastest: number | null; shortest: number | null }>>`
        SELECT
            COUNT(*) AS total,
            SUM(status = 'AC') AS ac,
            COUNT(DISTINCT IF(status = 'AC', userNumber, NULL)) AS acUsers,
            MIN(IF(status = 'AC' AND time >= 0, time, NULL)) AS fastest,
            MIN(IF(status = 'AC', codeLength, NULL)) AS shortest
        FROM submissions
        WHERE taskId = ${task.id}
    `;
    const [[stats], difficulty] = await Promise.all([statsPromise, getProblemDifficulty(task.taskid)]);

    const submissionCount = Number(stats?.total ?? 0);
    const acCount = Number(stats?.ac ?? 0);
    return {
        taskId: task.taskid,
        contestId: task.contestid,
        contestTitle: task.contest.title,
        submissionCount,
        acCount,
        acUserCount: Number(stats?.acUsers ?? 0),
        acRate: submissionCount > 0 ? (acCount / submissionCount) * 100 : null,
        fastestAcTime: stats?.fastest ?? null,
        shortestAcLength: stats?.shortest ?? null,
        difficulty,
    };
}
