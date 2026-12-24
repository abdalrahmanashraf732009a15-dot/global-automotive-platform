import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildProbePdf, parsePdf } from './pdf-parser.js';

test('reads the text out of a Flate-compressed PDF it built itself', () => {
  const parsed = parsePdf(buildProbePdf('Compression ratio 10.5 : 1'));
  assert.equal(parsed.encrypted, false);
  assert.equal(parsed.pageCount, 1);
  assert.equal(parsed.decodedStreams, 1);
  assert.equal(parsed.skippedStreams, 0);
  assert.ok(parsed.text.includes('Compression ratio 10.5'), parsed.text);
});

test('refuses a file that is not a PDF', () => {
  assert.throws(() => parsePdf(Buffer.from('not a pdf at all')), /not a PDF/);
});

test('refuses an encrypted PDF instead of guessing at its text', () => {
  const encrypted = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Encrypt 2 0 R >>\nendobj\n', 'latin1'),
    Buffer.from('/Type /Page\n', 'latin1'),
  ]);
  const parsed = parsePdf(encrypted);
  assert.equal(parsed.encrypted, true);
  assert.equal(parsed.textLength, 0);
  assert.match(parsed.note, /encrypted/);
});
