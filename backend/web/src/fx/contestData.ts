import { Database } from '../database';

export interface ContestEmbedData {
    contestId: string;
    title: string;
    /** ABC / ARC / AGC / AHC / Unknown 表示用 */
    typeLabel: string;
    isHeuristic: boolean;
    startTime: Date;
    endTime: Date;
    /** 分 */
    duration: number;
    ratingRangeBegin: number;
    ratingRangeEnd: number;
    /** ratedユーザーの数 (rating change eventベース)。0なら未取得/未集計 */
    ratedUsers: number;
    /** 優勝者 (place=1)。いなければnull */
    winnerName: string | null;
    submissionCount: number;
    acCount: number;
}

/** コンテストEmbed用のデータを取得する */
export async function getContestEmbedData(contestId: string): Promise<ContestEmbedData | null> {
    const db = Database.getDatabase();
    const contest = await db.contest.findUnique({
        where: { id: contestId },
        select: {
            id: true,
            title: true,
            contestType: true,
            isHeuristic: true,
            startTime: true,
            endTime: true,
            duration: true,
            ratingRangeBegin: true,
            ratingRangeEnd: true,
        },
    });
    if (!contest) return null;

    // ratedユーザー数と優勝者
    const ratingEvents = await db.userRatingChangeEvent.findMany({
        where: { contestId, isRated: true },
        select: { place: true, user: { select: { name: true } } },
    });
    const winnerEvent = ratingEvents.find((event) => event.place === 1);

    // 提出統計 (コンテストの全taskに対する提出)
    const submissionStats = await db.submissions.groupBy({
        by: ['status'],
        where: { task: { contestid: contestId } },
        _count: { _all: true },
    });
    let submissionCount = 0;
    let acCount = 0;
    for (const stat of submissionStats) {
        submissionCount += stat._count._all;
        if (stat.status === 'AC') acCount = stat._count._all;
    }

    const typeLabel = contest.isHeuristic ? 'AHC' : contest.contestType;
    return {
        contestId: contest.id,
        title: contest.title,
        typeLabel,
        isHeuristic: contest.isHeuristic,
        startTime: contest.startTime,
        endTime: contest.endTime,
        duration: contest.duration,
        ratingRangeBegin: contest.ratingRangeBegin,
        ratingRangeEnd: contest.ratingRangeEnd,
        ratedUsers: ratingEvents.length,
        winnerName: winnerEvent?.user.name || null,
        submissionCount,
        acCount,
    };
}

/** AHCはゴールド、それ以外はモノクロ */
export function getContestTypeColor(data: { isHeuristic: boolean }): string {
    return data.isHeuristic ? '#a16207' : '#111111';
}
