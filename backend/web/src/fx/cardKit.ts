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
