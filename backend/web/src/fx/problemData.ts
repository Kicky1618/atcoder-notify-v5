import { Database } from '../database';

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
    const [stats] = await db.$queryRaw<Array<{ total: bigint; ac: bigint | null; acUsers: bigint; fastest: number | null; shortest: number | null }>>`
        SELECT
            COUNT(*) AS total,
            SUM(status = 'AC') AS ac,
            COUNT(DISTINCT IF(status = 'AC', userNumber, NULL)) AS acUsers,
            MIN(IF(status = 'AC' AND time >= 0, time, NULL)) AS fastest,
            MIN(IF(status = 'AC', codeLength, NULL)) AS shortest
        FROM submissions
        WHERE taskId = ${task.id}
    `;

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
    };
}
