import sharp from 'sharp';

/** Image formats accepted for upload. Detection is by magic bytes, never extension. */
export type ImageFormat = 'jpeg' | 'png' | 'webp' | 'avif';

export function sniffImageFormat(buf: Buffer): ImageFormat | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  )
    return 'png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP')
    return 'webp';
  // AVIF: ISO-BMFF with the 'avif' (or 'avis') brand in the ftyp box
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12);
    if (brand === 'avif' || brand === 'avis') return 'avif';
  }
  return null;
}

/** Responsive widths generated for every accepted upload. PROPOSED values. */
export const RESPONSIVE_WIDTHS = [320, 768, 1280] as const;

/** Decompression-bomb guard: reject images above this pixel count. PROPOSED value. */
export const MAX_PIXELS = 40_000_000;

export interface ProcessedImage {
  width: number;
  height: number;
  webp: Buffer;
  sizes: { width: number; data: Buffer }[];
}

/**
 * Decode with sharp, reject pixel bombs, strip ALL metadata (EXIF incl. GPS),
 * re-encode to WebP, and produce the responsive sizes.
 */
export async function processImage(buf: Buffer): Promise<ProcessedImage> {
  const img = sharp(buf, { limitInputPixels: MAX_PIXELS });
  const meta = await img.metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (!width || !height) throw new Error('UNREADABLE_IMAGE');
  const webp = await img
    .clone()
    .rotate() // apply EXIF orientation before stripping it
    .webp({ quality: 82 })
    .toBuffer();
  const sizes: { width: number; data: Buffer }[] = [];
  for (const w of RESPONSIVE_WIDTHS) {
    if (w > width) continue; // never upscale
    sizes.push({
      width: w,
      data: await img.clone().rotate().resize({ width: w }).webp({ quality: 80 }).toBuffer(),
    });
  }
  return { width, height, webp, sizes };
}

/**
 * Re-encode a user upload in its own format with ALL metadata stripped
 * (EXIF incl. GPS and device data) and EXIF orientation applied. Community
 * and part photos were stored raw, so a phone photo served back carried
 * its location to anyone who fetched the file. Decoding here also rejects
 * pixel bombs and files that only carry image magic bytes.
 */
export async function stripUploadedPhoto(
  buf: Buffer,
  ext: 'jpg' | 'png' | 'webp',
): Promise<Buffer> {
  const img = sharp(buf, { limitInputPixels: MAX_PIXELS }).rotate();
  const meta = await img.metadata();
  if (!meta.width || !meta.height) throw new Error('UNREADABLE_IMAGE');
  if (ext === 'jpg') return img.jpeg({ quality: 90 }).toBuffer();
  if (ext === 'png') return img.png({ compressionLevel: 9 }).toBuffer();
  return img.webp({ quality: 90 }).toBuffer();
}
