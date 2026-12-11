import { Database } from '../database';
import type { UserEmbedData } from './embedHtml';

/**
 * Embed表示に必要なユーザー情報をDBから集約する。
 * 件数は count 集約で取得し、全件メモリ展開を避ける。
 */
const USER_EMBED_CACHE_TTL_MS = 5 * 60 * 1000;
const USER_EMBED_CACHE_LIMIT = 500;

interface UserEmbedCacheEntry {
    data: UserEmbedData;
    createdAt: number;
}

const userEmbedCache = new Map<string, UserEmbedCacheEntry>();
const inflightUserEmbedData = new Map<string, Promise<UserEmbedData | null>>();

function getCachedUserEmbedData(name: string): UserEmbedData | null {
    const entry = userEmbedCache.get(name);
    if (!entry) return null;
    if (Date.now() - entry.createdAt > USER_EMBED_CACHE_TTL_MS) {
        userEmbedCache.delete(name);
        return null;
    }
    return entry.data;
}

function setCachedUserEmbedData(name: string, data: UserEmbedData): void {
    if (userEmbedCache.size >= USER_EMBED_CACHE_LIMIT) {
        const oldest = userEmbedCache.keys().next().value;
        if (oldest !== undefined) userEmbedCache.delete(oldest);
    }
    userEmbedCache.set(name, { data, createdAt: Date.now() });
}

export async function getUserEmbedData(name: string): Promise<UserEmbedData | null> {
    const cached = getCachedUserEmbedData(name);
    if (cached) return cached;

    let inflight = inflightUserEmbedData.get(name);
    if (!inflight) {
        inflight = fetchUserEmbedData(name)
            .then((data) => {
                if (data) setCachedUserEmbedData(name, data);
                return data;
            })
            .finally(() => inflightUserEmbedData.delete(name));
        inflightUserEmbedData.set(name, inflight);
    }
    return inflight;
}

async function fetchUserEmbedData(name: string): Promise<UserEmbedData | null> {
    const db = Database.getDatabase();
    const user = await db.user.findUnique({
        where: { name },
        select: {
            id: true,
            name: true,
            country: true,
            algoRating: true,
            heuristicRating: true,
        },
    });
    if (!user) return null;

    const [contestCount, acCount, maxAlgoEvent, maxHeuristicEvent] = await Promise.all([
        db.userRatingChangeEvent.count({ where: { userId: user.id } }),
        db.submissions.count({ where: { userId: user.id, status: 'AC' } }),
        db.userRatingChangeEvent.findFirst({
            where: { userId: user.id, isHeuristic: false },
            orderBy: { newRating: 'desc' },
            select: { newRating: true },
        }),
        db.userRatingChangeEvent.findFirst({
            where: { userId: user.id, isHeuristic: true },
            orderBy: { newRating: 'desc' },
            select: { newRating: true },
        }),
    ]);

    return {
        id: user.id,
        name: user.name,
        country: user.country,
        algoRating: user.algoRating,
        heuristicRating: user.heuristicRating,
        maxAlgoRating: maxAlgoEvent ? maxAlgoEvent.newRating : user.algoRating >= 0 ? user.algoRating : null,
        maxHeuristicRating: maxHeuristicEvent ? maxHeuristicEvent.newRating : user.heuristicRating >= 0 ? user.heuristicRating : null,
        contestCount,
        acCount,
    };
}
