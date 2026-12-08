import { OG_CARD_HEIGHT, OG_CARD_WIDTH, fitFontSize, svgText } from './cardKit';
import { formatSubmissionDateTime } from './embedHtml';
import { getStatusColor, type SubmissionEmbedData } from './submissionData';

interface SubmissionCardOptions {
    siteName: string;
}

function detailRow(x: number, rightX: number, y: number, label: string, value: string, valueFontSize = 26): string {
    const fitted = fitFontSize(value, valueFontSize, rightX - x - 150, 0.52);
    return [
        svgText({ x, y, text: label, fontSize: 13, fill: '#999', letterSpacing: 2 }),
        svgText({ x: rightX, y, text: value, fontSize: fitted, weight: 600, fill: '#111', anchor: 'end' }),
        `<line x1="${x}" y1="${y + 22}" x2="${rightX}" y2="${y + 22}" stroke="#e8e8e8" stroke-width="1"/>`,
    ].join('');
}

/**
 * 1200x630 の提出用OGPカードSVGを組み立てる。
 * 左ペインにユーザーとジャッジ結果、右ペインに提出詳細を配置する。
 */
export function buildSubmissionCardSVG(sub: SubmissionEmbedData, options: SubmissionCardOptions): string {
    const statusColor = getStatusColor(sub.status);

    /* ── 左ペイン ── */
    const leftX = 72;
    const nameSize = fitFontSize(sub.userName, 52, 330);
    const statusSize = fitFontSize(sub.status, 120, 340, 0.5);

    const leftParts = [
        svgText({ x: leftX, y: 118, text: sub.userName, fontSize: nameSize, weight: 700, fill: '#111' }),
        svgText({ x: leftX, y: 156, text: 'AtCoder Submission', fontSize: 17, fill: '#888', letterSpacing: 1 }),
        svgText({ x: leftX, y: 218, text: 'JUDGE RESULT', fontSize: 13, fill: '#999', letterSpacing: 2 }),
        svgText({ x: leftX - 4, y: 330, text: sub.status, fontSize: statusSize, fontFamily: "'Squada One'", fill: statusColor }),
        svgText({ x: leftX, y: 420, text: `No. ${sub.submissionId}`, fontSize: 20, fill: '#666' }),
        svgText({ x: leftX, y: 458, text: formatSubmissionDateTime(sub.datetime), fontSize: 18, fill: '#888' }),
        svgText({ x: leftX, y: 500, text: `Score: ${sub.score}`, fontSize: 18, fill: '#666' }),
        svgText({ x: leftX, y: OG_CARD_HEIGHT - 44, text: options.siteName, fontSize: 16, fill: '#aaa' }),
    ].join('');

    /* ── 右ペイン: 詳細行 ── */
    const rowsX = 500;
    const rowsRightX = OG_CARD_WIDTH - 48;
    const timeText = sub.time >= 0 ? `${sub.time} ms` : '-';
    const memoryText = sub.memory >= 0 ? `${sub.memory} KB` : '-';
    const rows: Array<[string, string]> = [
        ['PROBLEM', sub.taskId],
        ['CONTEST', sub.contestTitle],
        ['LANGUAGE', sub.language],
        ['SCORE', sub.score.toString()],
        ['TIME', timeText],
        ['MEMORY', memoryText],
        ['CODE LENGTH', `${sub.codeLength} B`],
    ];
    const rowStartY = 96;
    const rowSpacing = 68;
    const rightParts = rows.map(([label, value], i) => detailRow(rowsX, rowsRightX, rowStartY + i * rowSpacing, label, value)).join('');

    const body = [
        `<rect width="${OG_CARD_WIDTH}" height="${OG_CARD_HEIGHT}" fill="#fafafa"/>`,
        /* 左端のジャッジ結果アクセントバー */
        `<rect width="14" height="${OG_CARD_HEIGHT}" fill="${statusColor}"/>`,
        /* 区切り線 */
        `<line x1="450" y1="60" x2="450" y2="${OG_CARD_HEIGHT - 60}" stroke="#e4e4e4" stroke-width="1"/>`,
        leftParts,
        rightParts,
    ].join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_CARD_WIDTH}" height="${OG_CARD_HEIGHT}" viewBox="0 0 ${OG_CARD_WIDTH} ${OG_CARD_HEIGHT}">${body}</svg>`;
}
