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

    const submissionCount = await db.submissions.count({ where: { taskId: task.id } });
    const acCount = await db.submissions.count({ where: { taskId: task.id, status: 'AC' } });

    // ACしたユニークユーザー数
    const acUsers = await db.submissions.groupBy({
        by: ['userId'],
        where: { taskId: task.id, status: 'AC' },
    });

    // 最速/最短AC
    const fastest = await db.submissions.findFirst({
        where: { taskId: task.id, status: 'AC', time: { gte: 0 } },
        orderBy: { time: 'asc' },
        select: { time: true },
    });
    const shortest = await db.submissions.findFirst({
        where: { taskId: task.id, status: 'AC' },
        orderBy: { codeLength: 'asc' },
        select: { codeLength: true },
    });

    return {
        taskId: task.taskid,
        contestId: task.contestid,
        contestTitle: task.contest.title,
        submissionCount,
        acCount,
        acUserCount: acUsers.length,
        acRate: submissionCount > 0 ? (acCount / submissionCount) * 100 : null,
        fastestAcTime: fastest ? fastest.time : null,
        shortestAcLength: shortest ? shortest.codeLength : null,
    };
}
