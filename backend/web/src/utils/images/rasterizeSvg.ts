import sharp from 'sharp';

export async function rasterizeSvgToPng(svg: string): Promise<Buffer> {
    return sharp(Buffer.from(svg)).png({ compressionLevel: 2 }).toBuffer();
}
