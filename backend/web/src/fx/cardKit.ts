import { escapeHtml } from './utils';

export const OG_CARD_WIDTH = 1200;
export const OG_CARD_HEIGHT = 630;

/** 外側の <svg> タグを剥がして中身だけ取り出す */
export function extractInnerSVG(svg: string): string {
    return svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
}

export function svgText(props: {
    x: number;
    y: number;
    text: string;
    fontSize: number;
    fontFamily?: string;
    fill?: string;
    anchor?: 'start' | 'middle' | 'end';
    weight?: number | string;
    letterSpacing?: number;
}): string {
    const { x, y, text, fontSize } = props;
    const fontFamily = props.fontFamily || 'Lato';
    const fill = props.fill || '#111';
    const anchor = props.anchor || 'start';
    const weight = props.weight ? ` font-weight="${props.weight}"` : '';
    const spacing = props.letterSpacing ? ` letter-spacing="${props.letterSpacing}"` : '';
    return `<text x="${x}" y="${y}" font-size="${fontSize}" font-family="${fontFamily}" fill="${fill}" text-anchor="${anchor}"${weight}${spacing}>${escapeHtml(text)}</text>`;
}

/** 測定なしで概算フィットさせる (ASCII 想定) */
export function fitFontSize(text: string, baseSize: number, maxWidth: number, widthFactor = 0.62): number {
    const estimated = text.length * baseSize * widthFactor;
    if (estimated <= maxWidth) return baseSize;
    return Math.floor((baseSize * maxWidth) / estimated);
}

export function statColumn(x: number, y: number, label: string, value: string): string {
    return [
        svgText({ x, y, text: label, fontSize: 13, fill: '#999', letterSpacing: 2 }),
        svgText({ x, y: y + 38, text: value, fontSize: 32, weight: 700, fill: '#111' }),
    ].join('');
}

export interface DetailCardRow {
    label: string;
    value: string;
}

export interface DetailCardOptions {
    /** 左ペイン上部の大きな名前 (ユーザー名 / 問題ID / コンテストID 等) */
    headerTitle: string;
    /** headerTitle の下の小さなサブタイトル */
    headerSubtitle: string;
    /** 大きく表示するテキストのラベル (例: JUDGE RESULT) */
    bigLabel: string;
    /** 大きく表示するテキスト (例: AC) */
    bigText: string;
    bigColor: string;
    /** 左端のアクセントバーの色 */
    accentColor: string;
    /** 左ペイン下部の小さなメタ情報行 */
    metaLines: string[];
    /** 右ペインの詳細行 */
    rows: DetailCardRow[];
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
 * 左ペインに概要・右ペインに詳細行を持つ1200x630カードの共通レイアウト。
 * submission / contest / problem で共用する。
 */
export function buildDetailCard(options: DetailCardOptions): string {
    const leftX = 72;
    const nameSize = fitFontSize(options.headerTitle, 52, 330);
    const subtitleSize = fitFontSize(options.headerSubtitle, 17, 350, 0.55);
    const bigSize = fitFontSize(options.bigText, 120, 340, 0.5);

    const metaParts = options.metaLines
        .map((line, i) => svgText({ x: leftX, y: 420 + i * 38, text: line, fontSize: 18, fill: '#666' }))
        .join('');

    const leftParts = [
        svgText({ x: leftX, y: 118, text: options.headerTitle, fontSize: nameSize, weight: 700, fill: '#111' }),
        svgText({ x: leftX, y: 156, text: options.headerSubtitle, fontSize: subtitleSize, fill: '#888', letterSpacing: 1 }),
        svgText({ x: leftX, y: 218, text: options.bigLabel, fontSize: 13, fill: '#999', letterSpacing: 2 }),
        svgText({ x: leftX - 4, y: 330, text: options.bigText, fontSize: bigSize, fontFamily: "'Squada One'", fill: options.bigColor }),
        metaParts,
        svgText({ x: leftX, y: OG_CARD_HEIGHT - 44, text: options.siteName, fontSize: 16, fill: '#aaa' }),
    ].join('');

    const rowsX = 500;
    const rowsRightX = OG_CARD_WIDTH - 48;
    const rowStartY = 96;
    const rowSpacing = 68;
    const rightParts = options.rows
        .map((row, i) => detailRow(rowsX, rowsRightX, rowStartY + i * rowSpacing, row.label, row.value))
        .join('');

    const body = [
        `<rect width="${OG_CARD_WIDTH}" height="${OG_CARD_HEIGHT}" fill="#fafafa"/>`,
        `<rect width="14" height="${OG_CARD_HEIGHT}" fill="${options.accentColor}"/>`,
        `<line x1="450" y1="60" x2="450" y2="${OG_CARD_HEIGHT - 60}" stroke="#e4e4e4" stroke-width="1"/>`,
        leftParts,
        rightParts,
    ].join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_CARD_WIDTH}" height="${OG_CARD_HEIGHT}" viewBox="0 0 ${OG_CARD_WIDTH} ${OG_CARD_HEIGHT}">${body}</svg>`;
}
