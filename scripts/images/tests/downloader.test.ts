import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { readImageDimensions, sniffImageFormat } from '../downloader.js';

/** Header fixtures only: these are the bytes a parser reads, not a sample image. */

function pngHeader(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write('IHDR', 12, 'latin1');
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

function jpegHeader(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(20);
  bytes.writeUInt16BE(0xffd8, 0);
  bytes.writeUInt16BE(0xffc0, 2);
  bytes.writeUInt16BE(0x0011, 4);
  bytes.writeUInt8(0x08, 6);
  bytes.writeUInt16BE(height, 7);
  bytes.writeUInt16BE(width, 9);
  return bytes;
}

function webpVp8xHeader(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(30);
  bytes.write('RIFF', 0, 'latin1');
  bytes.writeUInt32LE(22, 4);
  bytes.write('WEBP', 8, 'latin1');
  bytes.write('VP8X', 12, 'latin1');
  bytes.writeUInt32LE(10, 16);
  bytes.writeUIntLE(width - 1, 24, 3);
  bytes.writeUIntLE(height - 1, 27, 3);
  return bytes;
}

function gifHeader(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(13);
  bytes.write('GIF89a', 0, 'latin1');
  bytes.writeUInt16LE(width, 6);
  bytes.writeUInt16LE(height, 8);
  return bytes;
}

function avifHeader(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(48);
  bytes.writeUInt32BE(24, 0);
  bytes.write('ftyp', 4, 'latin1');
  bytes.write('avif', 8, 'latin1');
  bytes.writeUInt32BE(20, 20);
  bytes.write('ispe', 24, 'latin1');
  bytes.writeUInt32BE(width, 32);
  bytes.writeUInt32BE(height, 36);
  return bytes;
}

describe('sniffImageFormat', () => {
  it('recognises the containers the pipeline stores', () => {
    assert.equal(sniffImageFormat(jpegHeader(1600, 900)), 'jpeg');
    assert.equal(sniffImageFormat(pngHeader(1600, 900)), 'png');
    assert.equal(sniffImageFormat(webpVp8xHeader(1600, 900)), 'webp');
    assert.equal(sniffImageFormat(gifHeader(1600, 900)), 'gif');
    assert.equal(sniffImageFormat(avifHeader(1600, 900)), 'avif');
  });

  it('refuses an HTML error page served as an image', () => {
    assert.equal(
      sniffImageFormat(Buffer.from('<!DOCTYPE html><html><body>404</body></html>')),
      null,
    );
  });

  it('refuses an SVG: it is not a photo and it is not what a car listing needs', () => {
    assert.equal(sniffImageFormat(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null);
  });

  it('refuses a PDF', () => {
    assert.equal(sniffImageFormat(Buffer.from('%PDF-1.7\n%âãÏÓ\n', 'latin1')), null);
  });

  it('refuses a buffer too short to identify', () => {
    assert.equal(sniffImageFormat(Buffer.from([0xff, 0xd8])), null);
  });
});

describe('readImageDimensions', () => {
  it('reads PNG, JPEG, GIF, WebP and AVIF dimensions from the header', () => {
    assert.deepEqual(readImageDimensions(pngHeader(1920, 1080), 'png'), {
      width: 1920,
      height: 1080,
    });
    assert.deepEqual(readImageDimensions(jpegHeader(1600, 900), 'jpeg'), {
      width: 1600,
      height: 900,
    });
    assert.deepEqual(readImageDimensions(gifHeader(640, 480), 'gif'), { width: 640, height: 480 });
    assert.deepEqual(readImageDimensions(webpVp8xHeader(1280, 720), 'webp'), {
      width: 1280,
      height: 720,
    });
    assert.deepEqual(readImageDimensions(avifHeader(1500, 1000), 'avif'), {
      width: 1500,
      height: 1000,
    });
  });

  it('returns null when the header is truncated instead of guessing a size', () => {
    assert.equal(readImageDimensions(Buffer.alloc(10), 'png'), null);
    assert.equal(readImageDimensions(Buffer.alloc(10), 'avif'), null);
  });
});
