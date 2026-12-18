/**
 * Download and verify one image.
 *
 * Nothing is converted: the bytes that arrive are the bytes that are stored, because converting a
 * file would make a derivative and the licence gate is about what we are allowed to keep. The
 * downloader only proves the file is what it claims to be:
 *
 *   - HTTP 200 from a followed redirect
 *   - an image content type, and bytes that are actually an image container (an HTML error page
 *     served as image/* is caught here, not stored)
 *   - a signature the parser recognises (JPEG, PNG, GIF, WebP, AVIF)
 *   - pixel dimensions read from the file header, and at least the minimum size
 *   - the byte size within a ceiling
 *   - the SHA-256 of the stored bytes, so the report can point at one exact file
 */

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type ImageFormat = 'jpeg' | 'png' | 'gif' | 'webp' | 'avif';

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface DownloadedImage {
  finalUrl: string;
  contentType: string;
  format: ImageFormat;
  mime: string;
  width: number;
  height: number;
  byteLength: number;
  sha256: string;
  bytes: Buffer;
}

export interface DownloadOptions {
  minWidth?: number;
  minHeight?: number;
  maxBytes?: number;
  timeoutMs?: number;
  userAgent?: string;
}

const DEFAULT_USER_AGENT = 'global-automotive-platform/0.2 (image sourcing; contact: repo owner)';
const EXTENSION: Record<ImageFormat, string> = {
  jpeg: 'jpg',
  png: 'png',
  gif: 'gif',
  webp: 'webp',
  avif: 'avif',
};
const MIME: Record<ImageFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
};

export function extensionFor(format: ImageFormat): string {
  return EXTENSION[format];
}

/** Recognise the container from its first bytes. An HTML page, an SVG or a PDF is not an image here. */
export function sniffImageFormat(bytes: Buffer): ImageFormat | null {
  if (bytes.length < 12) {
    return null;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  const head = bytes.subarray(0, 6).toString('latin1');
  if (head === 'GIF87a' || head === 'GIF89a') {
    return 'gif';
  }
  if (
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'webp';
  }
  if (bytes.subarray(4, 8).toString('latin1') === 'ftyp') {
    const brand = bytes.subarray(8, 12).toString('latin1');
    if (brand === 'avif' || brand === 'avis') {
      return 'avif';
    }
  }
  return null;
}

/** Read the pixel dimensions out of the file header. No image library, no conversion. */
export function readImageDimensions(bytes: Buffer, format: ImageFormat): ImageDimensions | null {
  switch (format) {
    case 'png':
      return pngDimensions(bytes);
    case 'jpeg':
      return jpegDimensions(bytes);
    case 'gif':
      return bytes.length >= 10
        ? { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) }
        : null;
    case 'webp':
      return webpDimensions(bytes);
    case 'avif':
      return avifDimensions(bytes);
    default:
      return null;
  }
}

function pngDimensions(bytes: Buffer): ImageDimensions | null {
  if (bytes.length < 24 || bytes.subarray(12, 16).toString('latin1') !== 'IHDR') {
    return null;
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function jpegDimensions(bytes: Buffer): ImageDimensions | null {
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const isStartOfFrame =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isStartOfFrame) {
      return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
    }
    const segmentLength = bytes.readUInt16BE(offset + 2);
    if (segmentLength < 2) {
      return null;
    }
    offset += 2 + segmentLength;
  }
  return null;
}

function webpDimensions(bytes: Buffer): ImageDimensions | null {
  if (bytes.length < 30) {
    return null;
  }
  const chunk = bytes.subarray(12, 16).toString('latin1');
  if (chunk === 'VP8X') {
    return {
      width: 1 + bytes.readUIntLE(24, 3),
      height: 1 + bytes.readUIntLE(27, 3),
    };
  }
  if (chunk === 'VP8 ') {
    return {
      width: bytes.readUInt16LE(26) & 0x3fff,
      height: bytes.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === 'VP8L') {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

function avifDimensions(bytes: Buffer): ImageDimensions | null {
  const index = bytes.indexOf('ispe', 0, 'latin1');
  if (index < 0 || index + 16 > bytes.length) {
    return null;
  }
  return { width: bytes.readUInt32BE(index + 8), height: bytes.readUInt32BE(index + 12) };
}

/**
 * Wikimedia and the other hosts throttle a burst of downloads with HTTP 429. Backing off and
 * retrying is the documented behaviour; giving up on the first 429 would make a rate limit look
 * like a broken source.
 */
async function fetchWithBackoff(
  url: string,
  options: { userAgent: string; timeoutMs: number; attempts?: number },
): Promise<Response> {
  const attempts = options.attempts ?? 3;
  let wait = 1_000;
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(url, {
      headers: {
        'user-agent': options.userAgent,
        accept: 'image/jpeg,image/png,image/webp;q=0.9,image/avif;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(options.timeoutMs),
    });
    if ((response.status !== 429 && response.status !== 503) || attempt >= attempts) {
      return response;
    }
    const retryAfter = Number(response.headers.get('retry-after') ?? '0');
    const delay = retryAfter > 0 ? retryAfter * 1_000 : wait;
    await new Promise((resolve) => setTimeout(resolve, delay));
    wait *= 3;
  }
}

export async function downloadImage(
  url: string,
  options: DownloadOptions = {},
): Promise<DownloadedImage> {
  const minWidth = options.minWidth ?? 1_000;
  const minHeight = options.minHeight ?? 600;
  const maxBytes = options.maxBytes ?? 25 * 1024 * 1024;

  const response = await fetchWithBackoff(url, {
    userAgent: options.userAgent ?? DEFAULT_USER_AGENT,
    timeoutMs: options.timeoutMs ?? 30_000,
  });
  if (!response.ok) {
    throw new Error(`download failed: HTTP ${response.status} for ${url}`);
  }

  const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
  if (!contentType.startsWith('image/')) {
    throw new Error(
      `download refused: content type "${contentType || 'none'}" is not an image (${url})`,
    );
  }
  const declaredLength = Number(response.headers.get('content-length') ?? '0');
  if (declaredLength > maxBytes) {
    throw new Error(
      `download refused: ${declaredLength} bytes is over the ${maxBytes} byte ceiling`,
    );
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length === 0) {
    throw new Error(`download refused: zero bytes (${url})`);
  }
  if (bytes.length > maxBytes) {
    throw new Error(`download refused: ${bytes.length} bytes is over the ${maxBytes} byte ceiling`);
  }

  const format = sniffImageFormat(bytes);
  if (!format) {
    const preview = bytes.subarray(0, 16).toString('latin1').replace(/\s+/g, ' ');
    throw new Error(
      `download refused: the bytes are not a recognised raster image (starts "${preview}") for ${url}`,
    );
  }

  const dimensions = readImageDimensions(bytes, format);
  if (!dimensions) {
    throw new Error(
      `download refused: could not read pixel dimensions from the ${format} header (${url})`,
    );
  }
  if (dimensions.width < minWidth || dimensions.height < minHeight) {
    throw new Error(
      `download refused: ${dimensions.width}x${dimensions.height} is below the ${minWidth}x${minHeight} minimum (${url})`,
    );
  }

  return {
    finalUrl: response.url || url,
    contentType,
    format,
    mime: MIME[format],
    width: dimensions.width,
    height: dimensions.height,
    byteLength: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    bytes,
  };
}

/** Write the bytes exactly as downloaded. No re-encode, no resize. */
export async function saveImage(
  image: DownloadedImage,
  directory: string,
  key: string,
): Promise<string> {
  await mkdir(directory, { recursive: true });
  const path = join(directory, `${key}.${extensionFor(image.format)}`);
  await writeFile(path, image.bytes);
  return path;
}
