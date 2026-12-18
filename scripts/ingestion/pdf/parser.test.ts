import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildProbePdfPages, parsePdfPages } from './parser.js';

test('reads each page of a multi-page PDF it built itself, in page order', () => {
  const document = parsePdfPages(
    buildProbePdfPages(['Engine capacity 1,998 cm3', 'Length 4,709 mm\nWidth 1,827 mm']),
  );
  assert.equal(document.encrypted, false);
  assert.equal(document.structure, 'page-tree');
  assert.equal(document.pageCount, 2);
  assert.deepEqual(
    document.pages.map((page) => page.page),
    [1, 2],
  );
  assert.equal(document.pages[0].text, 'Engine capacity 1,998 cm3');
  assert.deepEqual(document.pages[1].lines, ['Length 4,709 mm', 'Width 1,827 mm']);
  assert.equal(document.skippedStreams, 0);
  assert.match(document.note, /2 of 2 page\(s\) carry readable text/);
});

test('refuses a file that is not a PDF', () => {
  assert.throws(() => parsePdfPages(Buffer.from('not a pdf at all')), /not a PDF/);
});

test('refuses an encrypted PDF instead of guessing at its text', () => {
  const encrypted = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Encrypt 2 0 R >>\nendobj\n', 'latin1'),
    Buffer.from('/Type /Page\n', 'latin1'),
  ]);
  const document = parsePdfPages(encrypted);
  assert.equal(document.encrypted, true);
  assert.equal(document.pages.length, 0);
  assert.match(document.note, /encrypted/);
});

test('a page it cannot decode comes back empty and counted, not invented', () => {
  const pdf = Buffer.from(
    [
      '%PDF-1.4',
      '1 0 obj',
      '<< /Type /Catalog /Pages 2 0 R >>',
      'endobj',
      '2 0 obj',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      'endobj',
      '3 0 obj',
      '<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>',
      'endobj',
      '4 0 obj',
      '<< /Length 4 /Filter /DCTDecode >>',
      'stream',
      'xxxx',
      'endstream',
      'endobj',
      '%%EOF',
      '',
    ].join('\n'),
    'latin1',
  );
  const document = parsePdfPages(pdf);
  assert.equal(document.structure, 'page-tree');
  assert.equal(document.pageCount, 1);
  assert.equal(document.pages[0].text, '');
  assert.equal(document.skippedStreams, 1);
  assert.match(document.note, /filter this reader does not decode/);
});

test('without a page tree it numbers the streams in file order and says so', () => {
  const pdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj\n<< /Length 34 >>\nstream\n', 'latin1'),
    Buffer.from('BT /F1 12 Tf 72 720 Td (Wheelbase 2,857 mm) Tj ET', 'latin1'),
    Buffer.from('\nendstream\nendobj\n%%EOF\n', 'latin1'),
  ]);
  const document = parsePdfPages(pdf);
  assert.equal(document.structure, 'stream-order');
  assert.equal(document.pageCount, 1);
  assert.match(document.pages[0].text, /Wheelbase 2,857 mm/);
  assert.match(document.note, /stream order/);
});
