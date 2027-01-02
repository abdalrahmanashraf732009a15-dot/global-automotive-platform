import assert from 'node:assert/strict';
import { test } from 'node:test';
import { webpSize } from '../src/lib/car-photos.ts';

function riff(chunk: string): Buffer {
  const buf = Buffer.alloc(30);
  buf.write('RIFF', 0, 'ascii');
  buf.write('WEBP', 8, 'ascii');
  buf.write(chunk, 12, 'ascii');
  return buf;
}

test('VP8X owner batch size reads 2048x1152', () => {
  const buf = riff('VP8X');
  buf.writeUIntLE(2047, 24, 3);
  buf.writeUIntLE(1151, 27, 3);
  assert.deepEqual(webpSize(buf), { width: 2048, height: 1152 });
});

test('VP8L and lossy VP8 sizes read from their headers', () => {
  const lossless = riff('VP8L');
  lossless[20] = 0x2f;
  lossless.writeUInt32LE(839 | (471 << 14), 21);
  assert.deepEqual(webpSize(lossless), { width: 840, height: 472 });

  const lossy = riff('VP8 ');
  lossy[23] = 0x9d;
  lossy[24] = 0x01;
  lossy[25] = 0x2a;
  lossy.writeUInt16LE(2048, 26);
  lossy.writeUInt16LE(1152, 28);
  assert.deepEqual(webpSize(lossy), { width: 2048, height: 1152 });
});

test('non-WebP buffers return null', () => {
  assert.equal(webpSize(Buffer.alloc(30)), null);
  assert.equal(webpSize(Buffer.from('RIFF')), null);
});
