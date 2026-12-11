import { Database } from '../database';

export interface UserActivityDay {
    /** YYYY-MM-DD */
    date: string;
    count: number;
}

export interface UserLanguageCount {
    language: string;
    count: number;
}

export interface UserActivityData {
    /** 直近約53週のAC数。0件の日は含めない */
    days: UserActivityDay[];
    /** 全期間のAC提出を正規化した言語別件数 */
    languages: UserLanguageCount[];
    totalAcCount: number;
}

interface ActivityCacheEntry {
    data: UserActivityData;
    createdAt: number;
}

const USER_ACTIVITY_CACHE_TTL_MS = 60 * 60 * 1000;
const USER_ACTIVITY_CACHE_LIMIT = 500;
const ACTIVITY_DAYS = 53 * 7;

const activityCache = new Map<number, ActivityCacheEntry>();
const inflightActivityData = new Map<number, Promise<UserActivityData>>();

function getCachedActivity(userId: number): UserActivityData | null {
    const entry = activityCache.get(userId);
    if (!entry) return null;
    if (Date.now() - entry.createdAt > USER_ACTIVITY_CACHE_TTL_MS) {
        activityCache.delete(userId);
        return null;
    }
    return entry.data;
}

function setCachedActivity(userId: number, data: UserActivityData): void {
    if (activityCache.size >= USER_ACTIVITY_CACHE_LIMIT) {
        const oldest = activityCache.keys().next().value;
        if (oldest !== undefined) activityCache.delete(oldest);
    }
    activityCache.set(userId, { data, createdAt: Date.now() });
}

function toCount(value: number | bigint): number {
    return typeof value === 'bigint' ? Number(value) : value;
}

/**
 * バージョン表記を落として言語比率が分かれすぎないようにする。
 * 例: "C++ 23 (GCC 12.2)" -> "C++", "Python (3.11.4)" -> "Python"
 */
export function normalizeLanguageName(language: string): string {
    return language
        .replace(/\s*\([^)]*\)\s*$/, '')
        .replace(/\s+\d+(?:\.\d+)?.*$/, '')
        .trim() || 'Unknown';
}

function mergeLanguages(rows: { language: string; count: number }[]): UserLanguageCount[] {
    const counts = new Map<string, number>();
    for (const row of rows) {
        const language = normalizeLanguageName(row.language);
        counts.set(language, (counts.get(language) || 0) + row.count);
    }
    return [...counts.entries()]
        .map(([language, count]) => ({ language, count }))
        .sort((a, b) => b.count - a.count || a.language.localeCompare(b.language));
}

async function fetchUserActivityData(userId: number): Promise<UserActivityData> {
    const db = Database.getDatabase();
    // DBはJST運用なので、JSTの日付境界に合わせる
    const jstTodayKey = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const jstTodayAsUtcDate = Date.parse(`${jstTodayKey}T00:00:00Z`);
    const since = new Date(jstTodayAsUtcDate - (ACTIVITY_DAYS - 1) * 24 * 60 * 60 * 1000 - 9 * 60 * 60 * 1000);

    const [dayRows, languageRows] = await Promise.all([
        db.$queryRawUnsafe<{ day: string; acCount: number | bigint }[]>(
            `SELECT DATE_FORMAT(datetime, '%Y-%m-%d') AS day, COUNT(*) AS acCount
             FROM submissions
             WHERE userNumber = ? AND status = 'AC' AND datetime >= ?
             GROUP BY DATE_FORMAT(datetime, '%Y-%m-%d')
             ORDER BY day ASC`,
            userId,
            since,
        ),
        db.$queryRawUnsafe<{ language: string; acCount: number | bigint }[]>(
            `SELECT language, COUNT(*) AS acCount
             FROM submissions
             WHERE userNumber = ? AND status = 'AC'
             GROUP BY language`,
            userId,
        ),
    ]);

    const languages = mergeLanguages(
        languageRows.map((row) => ({
            language: row.language,
            count: toCount(row.acCount),
        })),
    );

    return {
        days: dayRows.map((row) => ({ date: row.day, count: toCount(row.acCount) })),
        languages,
        totalAcCount: languages.reduce((sum, row) => sum + row.count, 0),
    };
}

/** AC草と言語比率の元データ。1時間キャッシュし、同時生成は1回に束ねる */
export async function getUserActivityData(userId: number): Promise<UserActivityData> {
    const cached = getCachedActivity(userId);
    if (cached) return cached;

    let inflight = inflightActivityData.get(userId);
    if (!inflight) {
        inflight = fetchUserActivityData(userId)
            .then((data) => {
                setCachedActivity(userId, data);
                return data;
            })
            .finally(() => inflightActivityData.delete(userId));
        inflightActivityData.set(userId, inflight);
    }
    return inflight;
}
