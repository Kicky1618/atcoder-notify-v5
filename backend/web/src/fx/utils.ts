/**
 * fxatcoder.jp 用 Embed サーバーのユーティリティ。
 * canvas や DB に依存しない pure な関数のみを置く。
 */

export function escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Discord 埋め込みのサイドバー色などに使う AtCoder レーティング帯の色 */
export function getRatingTierColor(rating: number): string {
    const COLORS = [
        { rating: 2800, color: '#FF0000' },
        { rating: 2400, color: '#FF8000' },
        { rating: 2000, color: '#C0C000' },
        { rating: 1600, color: '#0000FF' },
        { rating: 1200, color: '#00C0C0' },
        { rating: 800, color: '#008000' },
        { rating: 400, color: '#804000' },
        { rating: 0, color: '#808080' },
    ];
    for (const tier of COLORS) {
        if (rating >= tier.rating) return tier.color;
    }
    return '#808080';
}

/** ダーク背景向けの AtCoder レーティング帯の色 (AtCoder Problems ThemeDark 相当) */
export function getRatingTierColorDark(rating: number): string {
    if (rating < 0) return '#FFFFFF';
    const COLORS = [
        { rating: 2800, color: '#FF6767' },
        { rating: 2400, color: '#FFB836' },
        { rating: 2000, color: '#FFFF56' },
        { rating: 1600, color: '#8888FF' },
        { rating: 1200, color: '#42E0E0' },
        { rating: 800, color: '#3FAF3F' },
        { rating: 400, color: '#B08C56' },
        { rating: 0, color: '#C0C0C0' },
    ];
    for (const tier of COLORS) {
        if (rating >= tier.rating) return tier.color;
    }
    return '#C0C0C0';
}

export function getRatingTierName(rating: number): string {
    if (rating >= 2800) return 'Red';
    if (rating >= 2400) return 'Orange';
    if (rating >= 2000) return 'Yellow';
    if (rating >= 1600) return 'Blue';
    if (rating >= 1200) return 'Cyan';
    if (rating >= 800) return 'Green';
    if (rating >= 400) return 'Brown';
    return 'Gray';
}

/**
 * リッチEmbedを返すべきクローラーかどうかを User-Agent から判定する。
 * 主要な SNS / チャット系クローラーを列挙する。
 */
const CRAWLER_PATTERN =
    /discordbot|twitterbot|facebookexternalhit|slackbot|telegrambot|whatsapp|linkedinbot|embedly|quora link preview|pinterest|redditbot|skypeuripreview|vkshare|linepoker|mastodon|misskey|pleroma|gotosocial|fediverse|bluesky|bsky|threads|applebot|googlebot|bingbot|baiduspider|yandex|duckduckbot|curl|wget|python-requests|axios|node-fetch|insomnia|postman/i;

export function isCrawler(userAgent: string | undefined | null): boolean {
    if (!userAgent) return true; // UA が無いクライアントは埋め込み用途とみなす
    return CRAWLER_PATTERN.test(userAgent);
}

/** 明らかに通常のブラウザなら true。クローラー判定が優先される。 */
export function isBrowser(userAgent: string | undefined | null): boolean {
    if (!userAgent) return false;
    if (isCrawler(userAgent)) return false;
    return /mozilla\/\d/i.test(userAgent) && /chrome|firefox|safari|edg|opr|opera/i.test(userAgent);
}
