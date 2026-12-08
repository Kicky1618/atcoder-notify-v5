import { getRatingTierColor, getRatingTierName } from './utils';
import { OG_CARD_HEIGHT, OG_CARD_WIDTH, extractInnerSVG, fitFontSize, statColumn, svgText } from './cardKit';
import type { UserEmbedData } from './embedHtml';

export { OG_CARD_WIDTH, OG_CARD_HEIGHT, extractInnerSVG };

interface CardOptions {
    /** buildRatingSummarySVG などで生成したレーティンググラフSVG (外側の <svg> タグ付き) */
    graphSVG: string | null;
    /** 大きく表示するレーティング種別 */
    ratingType: 'algorithm' | 'heuristic';
    siteName: string;
}

/**
 * 1200x630 のOGPカードSVGを組み立てる。
 * 左ペインにユーザー情報、右ペインにレーティンググラフを配置する。
 */
export function buildUserCardSVG(user: UserEmbedData, options: CardOptions): string {
    const isHeuristic = options.ratingType === 'heuristic';
    const rating = isHeuristic ? user.heuristicRating : user.algoRating;
    const maxRating = isHeuristic ? user.maxHeuristicRating : user.maxAlgoRating;
    const tierColor = getRatingTierColor(Math.max(0, rating));
    const tierName = getRatingTierName(Math.max(0, rating));

    /* ── 右ペイン: グラフ (640x440 を 700x481 にスケール) ── */
    const graphW = 700;
    const graphH = 481;
    const graphX = OG_CARD_WIDTH - graphW - 30;
    const graphY = Math.round((OG_CARD_HEIGHT - graphH) / 2);
    let graphPanel = '';
    if (options.graphSVG) {
        const inner = extractInnerSVG(options.graphSVG);
        graphPanel = `<svg x="${graphX}" y="${graphY}" width="${graphW}" height="${graphH}" viewBox="0 0 640 440">${inner}</svg>`;
    }

    /* ── 左ペイン ── */
    const leftX = 72;
    const nameSize = fitFontSize(user.name, 52, 330);
    const ratingLabel = isHeuristic ? 'HEURISTIC RATING' : 'ALGORITHM RATING';
    const ratingText = rating >= 0 ? rating.toString() : '-';

    const stats: string[] = [];
    const statY = 420;
    if (maxRating !== null) {
        stats.push(statColumn(leftX, statY, 'HIGHEST', maxRating.toString()));
    }
    stats.push(statColumn(leftX + 115, statY, 'CONTESTS', user.contestCount.toString()));
    stats.push(statColumn(leftX + 230, statY, 'AC', user.acCount.toString()));

    const heuristicNote =
        !isHeuristic && user.heuristicRating >= 0
            ? svgText({ x: leftX, y: 500, text: `Heuristic: ${user.heuristicRating}`, fontSize: 18, fill: '#666' })
            : '';

    const body = [
        /* 背景 */
        `<rect width="${OG_CARD_WIDTH}" height="${OG_CARD_HEIGHT}" fill="#fafafa"/>`,
        /* 左端のレート帯アクセントバー */
        `<rect width="14" height="${OG_CARD_HEIGHT}" fill="${tierColor}"/>`,
        /* グラフと左ペインの区切り線 */
        `<line x1="${graphX - 40}" y1="60" x2="${graphX - 40}" y2="${OG_CARD_HEIGHT - 60}" stroke="#e4e4e4" stroke-width="1"/>`,
        /* ユーザー名 */
        svgText({ x: leftX, y: 118, text: user.name, fontSize: nameSize, weight: 700, fill: '#111' }),
        svgText({ x: leftX, y: 156, text: `${tierName} / AtCoder User`, fontSize: 17, fill: '#888', letterSpacing: 1 }),
        /* レーティング */
        svgText({ x: leftX, y: 218, text: ratingLabel, fontSize: 13, fill: '#999', letterSpacing: 2 }),
        svgText({ x: leftX - 4, y: 330, text: ratingText, fontSize: 120, fontFamily: "'Squada One'", fill: tierColor }),
        /* 統計 */
        ...stats,
        heuristicNote,
        /* ブランディング */
        svgText({ x: leftX, y: OG_CARD_HEIGHT - 44, text: options.siteName, fontSize: 16, fill: '#aaa' }),
        graphPanel,
        `<rect x="${graphX}" y="${graphY}" width="${graphW}" height="${graphH}" fill="none" stroke="#e0e0e0" stroke-width="1"/>`,
    ].join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_CARD_WIDTH}" height="${OG_CARD_HEIGHT}" viewBox="0 0 ${OG_CARD_WIDTH} ${OG_CARD_HEIGHT}">${body}</svg>`;
}
