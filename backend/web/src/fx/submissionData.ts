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

/** submissionId (BigInt) からEmbed用のデータを取得する */
export async function getSubmissionEmbedData(id: string): Promise<SubmissionEmbedData | null> {
    if (!/^\d+$/.test(id)) return null;
    let bigintId: bigint;
    try {
        bigintId = BigInt(id);
    } catch {
        return null;
    }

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
