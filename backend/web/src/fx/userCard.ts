import { getRatingTierColor, getRatingTierName } from './utils';
import { OG_CARD_HEIGHT, OG_CARD_WIDTH, extractInnerSVG, fitFontSize, statColumn, svgText } from './cardKit';
import type { UserEmbedData } from './embedHtml';
import type { UserActivityData, UserLanguageCount } from './userActivity';

export { OG_CARD_WIDTH, OG_CARD_HEIGHT, extractInnerSVG };

interface CardOptions {
    /** buildHistorySVG で生成したレーティンググラフSVG (外側の <svg> タグ付き) */
    graphSVG: string | null;
    /** 大きく表示するレーティング種別 */
    ratingType: 'algorithm' | 'heuristic';
    activity: UserActivityData | null;
    siteName: string;
}

const HEATMAP_COLORS = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'];
const LANGUAGE_COLORS = ['#3572A5', '#f34b7d', '#00ADD8', '#b07219', '#A97BFF', '#999999'];

function heatmapColor(count: number): string {
    if (count <= 0) return HEATMAP_COLORS[0];
    if (count <= 2) return HEATMAP_COLORS[1];
    if (count <= 5) return HEATMAP_COLORS[2];
    if (count <= 9) return HEATMAP_COLORS[3];
    return HEATMAP_COLORS[4];
}

function jstDateKey(date: Date): string {
    return new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function addUtcDays(date: Date, days: number): Date {
    const next = new Date(date);
    next.setUTCDate(next.getUTCDate() + days);
    return next;
}

function buildHeatmapSVG(activity: UserActivityData, x: number, y: number, width: number): string {
    const countByDate = new Map(activity.days.map((day) => [day.date, day.count]));
    const today = new Date(`${jstDateKey(new Date())}T00:00:00Z`);
    const endOfWeek = addUtcDays(today, 6 - today.getUTCDay());
    const start = addUtcDays(endOfWeek, -(53 * 7 - 1));
    const cell = 10;
    const gap = 2;
    const step = cell + gap;
    const cells: string[] = [];
    let recentCount = 0;

    for (let index = 0; index < 53 * 7; ++index) {
        const date = addUtcDays(start, index);
        if (date > today) break;
        const key = date.toISOString().slice(0, 10);
        const count = countByDate.get(key) || 0;
        recentCount += count;
        const week = Math.floor(index / 7);
        const weekday = index % 7;
        cells.push(
            `<rect x="${x + week * step}" y="${y + 18 + weekday * step}" width="${cell}" height="${cell}" rx="2" fill="${heatmapColor(count)}"/>`,
        );
    }

    return [
        svgText({ x, y, text: 'AC ACTIVITY', fontSize: 13, fill: '#999', letterSpacing: 2 }),
        svgText({ x: x + width, y, text: `${recentCount} AC / 53 weeks`, fontSize: 13, fill: '#999', anchor: 'end' }),
        ...cells,
    ].join('');
}

function compactLanguageCounts(languages: UserLanguageCount[]): UserLanguageCount[] {
    if (languages.length <= 6) return languages;
    const top = languages.slice(0, 5);
    const otherCount = languages.slice(5).reduce((sum, row) => sum + row.count, 0);
    return [...top, { language: 'Other', count: otherCount }];
}

function formatPercent(count: number, total: number): string {
    const percent = (count / total) * 100;
    if (percent >= 10) return `${Math.round(percent)}%`;
    if (percent >= 1) return `${percent.toFixed(1)}%`;
    return '<1%';
}

function buildLanguageRatioSVG(activity: UserActivityData, x: number, y: number, width: number): string {
    const title = [
        svgText({ x, y, text: 'AC LANGUAGE RATIO', fontSize: 13, fill: '#999', letterSpacing: 2 }),
        svgText({ x: x + width, y, text: `${activity.totalAcCount} AC`, fontSize: 13, fill: '#999', anchor: 'end' }),
    ];
    if (activity.totalAcCount <= 0) {
        return [...title, svgText({ x, y: y + 42, text: 'No AC submissions yet', fontSize: 16, fill: '#aaa' })].join('');
    }

    const languages = compactLanguageCounts(activity.languages);
    const barY = y + 16;
    const barHeight = 16;
    const segments: string[] = [];
    let offset = 0;
    languages.forEach((row, index) => {
        const segmentWidth = index === languages.length - 1 ? width - offset : Math.max(1, (row.count / activity.totalAcCount) * width);
        segments.push(
            `<rect x="${x + offset}" y="${barY}" width="${segmentWidth}" height="${barHeight}" fill="${LANGUAGE_COLORS[index % LANGUAGE_COLORS.length]}"/>`,
        );
        offset += segmentWidth;
    });

    const legends = languages.map((row, index) => {
        const column = index % 3;
        const line = Math.floor(index / 3);
        const legendX = x + column * (width / 3);
        const legendY = barY + 40 + line * 21;
        const label = `${row.language} ${formatPercent(row.count, activity.totalAcCount)}`;
        return [
            `<circle cx="${legendX + 5}" cy="${legendY - 4}" r="4" fill="${LANGUAGE_COLORS[index % LANGUAGE_COLORS.length]}"/>`,
            svgText({ x: legendX + 15, y: legendY, text: label, fontSize: fitFontSize(label, 13, width / 3 - 22, 0.55), fill: '#555' }),
        ].join('');
    });

    return [
        ...title,
        `<rect x="${x}" y="${barY}" width="${width}" height="${barHeight}" rx="8" fill="#eee"/>`,
        `<clipPath id="language-ratio-clip"><rect x="${x}" y="${barY}" width="${width}" height="${barHeight}" rx="8"/></clipPath>`,
        `<g clip-path="url(#language-ratio-clip)">${segments.join('')}</g>`,
        ...legends,
    ].join('');
}

/**
 * 1200x630 のOGPカードSVGを組み立てる。
 * 左ペインにユーザー情報、右ペインにレーティンググラフ・AC草・言語割合を配置する。
 */
export function buildUserCardSVG(user: UserEmbedData, options: CardOptions): string {
    const isHeuristic = options.ratingType === 'heuristic';
    const rating = isHeuristic ? user.heuristicRating : user.algoRating;
    const maxRating = isHeuristic ? user.maxHeuristicRating : user.maxAlgoRating;
    const tierColor = getRatingTierColor(Math.max(0, rating));
    const tierName = getRatingTierName(Math.max(0, rating));

    /* ── 右ペイン ── */
    const graphW = 640;
    const graphH = 360;
    const graphX = 490;
    const graphY = 25;
    const rightX = graphX;
    const rightWidth = 640;
    let graphPanel = '';
    if (options.graphSVG) {
        const inner = extractInnerSVG(options.graphSVG);
        graphPanel = `<svg x="${graphX}" y="${graphY}" width="${graphW}" height="${graphH}" viewBox="0 0 640 360">${inner}</svg>`;
    }

    const activityPanel = options.activity
        ? [
              `<line x1="${rightX}" y1="398" x2="${rightX + rightWidth}" y2="398" stroke="#e8e8e8" stroke-width="1"/>`,
              buildHeatmapSVG(options.activity, rightX, 414, rightWidth),
              buildLanguageRatioSVG(options.activity, rightX, 528, rightWidth),
          ].join('')
        : '';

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
        `<rect width="${OG_CARD_WIDTH}" height="${OG_CARD_HEIGHT}" fill="#fafafa"/>`,
        `<rect width="14" height="${OG_CARD_HEIGHT}" fill="${tierColor}"/>`,
        `<line x1="${graphX - 40}" y1="60" x2="${graphX - 40}" y2="${OG_CARD_HEIGHT - 60}" stroke="#e4e4e4" stroke-width="1"/>`,
        svgText({ x: leftX, y: 118, text: user.name, fontSize: nameSize, weight: 700, fill: '#111' }),
        svgText({ x: leftX, y: 156, text: `${tierName} / AtCoder User`, fontSize: 17, fill: '#888', letterSpacing: 1 }),
        svgText({ x: leftX, y: 218, text: ratingLabel, fontSize: 13, fill: '#999', letterSpacing: 2 }),
        svgText({ x: leftX - 4, y: 330, text: ratingText, fontSize: 120, fontFamily: "'Squada One'", fill: tierColor }),
        ...stats,
        heuristicNote,
        svgText({ x: leftX, y: OG_CARD_HEIGHT - 44, text: options.siteName, fontSize: 16, fill: '#aaa' }),
        graphPanel,
        `<rect x="${graphX}" y="${graphY}" width="${graphW}" height="${graphH}" fill="none" stroke="#e0e0e0" stroke-width="1"/>`,
        activityPanel,
    ].join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_CARD_WIDTH}" height="${OG_CARD_HEIGHT}" viewBox="0 0 ${OG_CARD_WIDTH} ${OG_CARD_HEIGHT}">${body}</svg>`;
}
