import { Database } from '../database';
import type { UserEmbedData } from './embedHtml';

/**
 * Embed表示に必要なユーザー情報をDBから集約する。
 * 件数は count 集約で取得し、全件メモリ展開を避ける。
 */
export async function getUserEmbedData(name: string): Promise<UserEmbedData | null> {
    const db = Database.getDatabase();
    const user = await db.user.findUnique({
        where: { name },
        select: {
            name: true,
            country: true,
            algoRating: true,
            heuristicRating: true,
        },
    });
    if (!user) return null;

    const [contestCount, acCount, submissionCount, maxAlgoEvent, maxHeuristicEvent] = await Promise.all([
        db.userRatingChangeEvent.count({ where: { user: { name } } }),
        db.submissions.count({ where: { user: { name }, status: 'AC' } }),
        db.submissions.count({ where: { user: { name } } }),
        db.userRatingChangeEvent.findFirst({
            where: { user: { name }, isHeuristic: false },
            orderBy: { newRating: 'desc' },
            select: { newRating: true },
        }),
        db.userRatingChangeEvent.findFirst({
            where: { user: { name }, isHeuristic: true },
            orderBy: { newRating: 'desc' },
            select: { newRating: true },
        }),
    ]);

    return {
        name: user.name,
        country: user.country,
        algoRating: user.algoRating,
        heuristicRating: user.heuristicRating,
        maxAlgoRating: maxAlgoEvent ? maxAlgoEvent.newRating : user.algoRating >= 0 ? user.algoRating : null,
        maxHeuristicRating: maxHeuristicEvent ? maxHeuristicEvent.newRating : user.heuristicRating >= 0 ? user.heuristicRating : null,
        contestCount,
        acCount,
        submissionCount,
    };
}
