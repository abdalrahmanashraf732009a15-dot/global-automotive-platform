/**
 * A page-aware text reader for the PDF catalogues this project cites.
 *
 * `../pdf-parser.ts` answers one question: what strings does this file print? It returns a single
 * block of text and no page numbers, which is enough to check a quote by hand. WP20 needs the other
 * half: every extracted figure is attributed to the page it was printed on, so this reader keeps
 * the document's own page tree and returns each page's text separately.
 *
 * It is not a PDF library and does not pretend to be one. It reads the object structure directly:
 * the catalog, the page tree down through `/Kids`, the `/Contents` stream of each page, and the
 * literal strings inside those streams. FlateDecode and uncompressed streams are read; anything
 * else is counted and reported. Encrypted files are refused outright rather than half-read, and a
 * page whose text could not be decoded comes back empty instead of plausible. A scanned catalogue
 * is a picture of a page: it carries no strings, so it reads as empty pages and the note says so.
 *
 * When the page tree cannot be resolved (a damaged cross-reference, an unusual producer) the reader
 * falls back to numbering the content streams in file order and says that in `note`, because a
 * page number that is quietly wrong is worse than one that is labelled approximate.
 */
import { deflateSync, inflateSync } from 'node:zlib';

export interface PdfPage {
  /** 1-based, in the document's own page order. */
  page: number;
  text: string;
  /** `text` split into the lines the content streams drew, which is what the extractor matches on. */
  lines: string[];
  decodedStreams: number;
  skippedStreams: number;
}

export type PdfStructure = 'page-tree' | 'stream-order';

export interface ParsedPdfDocument {
  pageCount: number;
  pages: PdfPage[];
  structure: PdfStructure;
  encrypted: boolean;
  decodedStreams: number;
  skippedStreams: number;
  note: string;
}

interface PdfObjectEntry {
  number: number;
  /** Character offsets into the latin1 view, which are byte offsets into the file. */
  start: number;
  end: number;
}

interface StreamLocator {
  /** The dictionary text in front of `stream`, which is where the filter is named. */
  header: string;
  dataStart: number;
  dataEnd: number;
}

/** `N G obj`, the header every indirect object starts with. */
const OBJECT_HEADER = /(\d+)\s+\d+\s+obj\b/g;
/** A stream opening. The look-behind keeps `endstream` from matching as a `stream`. */
const STREAM_START = /(?<![A-Za-z])stream\r?\n/g;
/** The tokens that matter inside a content stream: shown strings and the operators that move. */
const CONTENT_TOKEN = /\((?:\\[\s\S]|[^\\()])*\)|<[0-9A-Fa-f\s]+>|T[Jj*]|TD|Td|Tm|'|"/g;

export function parsePdfPages(buffer: Uint8Array): ParsedPdfDocument {
  const latin1 = Buffer.from(buffer).toString('latin1');
  if (!latin1.startsWith('%PDF-')) {
    throw new Error('not a PDF: the file does not start with %PDF-');
  }
  if (/\/Encrypt\s/.test(latin1)) {
    return {
      pageCount: 0,
      pages: [],
      structure: 'stream-order',
      encrypted: true,
      decodedStreams: 0,
      skippedStreams: 0,
      note: 'encrypted PDF: refusing to read it, no text extracted',
    };
  }

  const objects = indexObjects(latin1);
  const byTree = readPagesByTree(latin1, objects);
  const structure: PdfStructure = byTree === null ? 'stream-order' : 'page-tree';
  const pageStreams = byTree ?? readStreamsInOrder(latin1);

  let decodedStreams = 0;
  let skippedStreams = 0;
  const pages: PdfPage[] = pageStreams.map((streams, index) => {
    const chunks: string[] = [];
    let decoded = 0;
    let skipped = 0;
    for (const stream of streams) {
      const content = decodeStream(buffer, stream);
      if (content === null) {
        skipped += 1;
        continue;
      }
      decoded += 1;
      const text = extractText(content);
      if (text.length > 0) chunks.push(text);
    }
    decodedStreams += decoded;
    skippedStreams += skipped;
    const text = chunks.join('\n').trim();
    return {
      page: index + 1,
      text,
      lines: splitLines(text),
      decodedStreams: decoded,
      skippedStreams: skipped,
    };
  });

  return {
    pageCount: pages.length,
    pages,
    structure,
    encrypted: false,
    decodedStreams,
    skippedStreams,
    note: describe(pages, structure, skippedStreams),
  };
}

/**
 * Builds a multi-page PDF in memory, one Flate-compressed content stream per page, one drawn line
 * per input line. The tests and `--probe` use it so they can prove the reader against a real object
 * structure without a file from anyone's machine. It writes no cross-reference table: this reader
 * scans for objects rather than following one, and a fixture that only this reader can open would
 * prove less than it appears to.
 */
export function buildProbePdfPages(pages: readonly string[]): Buffer {
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n', 'latin1')];
  const kids = pages.map((_, index) => `${3 + index * 2} 0 R`).join(' ');
  parts.push(Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1'));
  parts.push(
    Buffer.from(
      `2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\nendobj\n`,
      'latin1',
    ),
  );
  pages.forEach((text, index) => {
    const pageObject = 3 + index * 2;
    const contentObject = pageObject + 1;
    parts.push(
      Buffer.from(
        `${pageObject} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
          `/Contents ${contentObject} 0 R >>\nendobj\n`,
        'latin1',
      ),
    );
    const compressed = deflateSync(Buffer.from(contentStream(text), 'latin1'));
    parts.push(
      Buffer.from(
        `${contentObject} 0 obj\n<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`,
        'latin1',
      ),
    );
    parts.push(compressed);
    parts.push(Buffer.from('\nendstream\nendobj\n', 'latin1'));
  });
  parts.push(Buffer.from('%%EOF\n', 'latin1'));
  return Buffer.concat(parts);
}

/** One `BT … ET` block per line, so every input line comes back as one drawn line. */
function contentStream(text: string): string {
  return text
    .split('\n')
    .map((line, index) => `BT /F1 12 Tf 72 ${720 - index * 14} Td (${escapePdfString(line)}) Tj ET`)
    .join('\n');
}

function escapePdfString(value: string): string {
  return value.replace(/[()\\]/g, (character) => `\\${character}`);
}

function indexObjects(latin1: string): Map<number, PdfObjectEntry> {
  const objects = new Map<number, PdfObjectEntry>();
  const pattern = new RegExp(OBJECT_HEADER.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(latin1)) !== null) {
    const start = match.index + match[0].length;
    let end = latin1.indexOf('endobj', start);
    if (end < 0) end = latin1.length;
    // A stream body can contain the bytes of `endobj`; when one is present, the object ends after
    // its `endstream`, not inside it.
    const streamAt = latin1.indexOf('stream', start);
    if (streamAt >= 0 && streamAt < end) {
      const endStream = latin1.indexOf('endstream', streamAt);
      if (endStream >= 0) {
        const after = latin1.indexOf('endobj', endStream + 'endstream'.length);
        end = after < 0 ? latin1.length : after;
      }
    }
    objects.set(Number.parseInt(match[1], 10), {
      number: Number.parseInt(match[1], 10),
      start,
      end,
    });
    pattern.lastIndex = end;
  }
  return objects;
}

function readPagesByTree(
  latin1: string,
  objects: Map<number, PdfObjectEntry>,
): StreamLocator[][] | null {
  let catalog: PdfObjectEntry | undefined;
  for (const object of objects.values()) {
    if (/\/Type\s*\/Catalog/.test(objectBody(latin1, object))) {
      catalog = object;
      break;
    }
  }
  if (catalog === undefined) return null;
  const root = objectBody(latin1, catalog).match(/\/Pages\s+(\d+)\s+\d+\s+R/);
  if (root === null) return null;

  const order: number[] = [];
  const walk = (number: number, depth: number): void => {
    if (depth > 32) return;
    const object = objects.get(number);
    if (object === undefined) return;
    const dictionary = objectBody(latin1, object);
    const kids = dictionary.match(/\/Kids\s*\[([^\]]*)\]/);
    if (kids !== null) {
      for (const kid of kids[1].matchAll(/(\d+)\s+\d+\s+R/g)) {
        walk(Number.parseInt(kid[1], 10), depth + 1);
      }
      return;
    }
    if (/\/Type\s*\/Page\b(?!s)/.test(dictionary)) order.push(number);
  };
  walk(Number.parseInt(root[1], 10), 0);
  if (order.length === 0) return null;

  return order.map((number) => {
    const object = objects.get(number);
    if (object === undefined) return [];
    const dictionary = objectBody(latin1, object);
    const single = dictionary.match(/\/Contents\s+(\d+)\s+\d+\s+R/);
    const array = dictionary.match(/\/Contents\s*\[([^\]]*)\]/);
    const refs =
      array !== null
        ? [...array[1].matchAll(/(\d+)\s+\d+\s+R/g)].map((ref) => Number.parseInt(ref[1], 10))
        : single !== null
          ? [Number.parseInt(single[1], 10)]
          : [];
    const locators: StreamLocator[] = [];
    for (const ref of refs) {
      const content = objects.get(ref);
      if (content === undefined) continue;
      const locator = locatorFor(latin1, content);
      if (locator !== null) locators.push(locator);
    }
    return locators;
  });
}

function readStreamsInOrder(latin1: string): StreamLocator[][] {
  const pages: StreamLocator[][] = [];
  const pattern = new RegExp(STREAM_START.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(latin1)) !== null) {
    const dataStart = match.index + match[0].length;
    const dataEnd = latin1.indexOf('endstream', dataStart);
    if (dataEnd < 0) break;
    pages.push([
      {
        header: latin1.slice(Math.max(0, match.index - 400), match.index),
        dataStart,
        dataEnd,
      },
    ]);
    pattern.lastIndex = dataEnd;
  }
  return pages;
}

function locatorFor(latin1: string, object: PdfObjectEntry): StreamLocator | null {
  const body = latin1.slice(object.start, object.end);
  const match = /(?<![A-Za-z])stream\r?\n/.exec(body);
  if (match === null) return null;
  const dataStart = object.start + match.index + match[0].length;
  const dataEnd = latin1.indexOf('endstream', dataStart);
  if (dataEnd < 0) return null;
  return { header: body.slice(0, match.index), dataStart, dataEnd };
}

function objectBody(latin1: string, object: PdfObjectEntry): string {
  return latin1.slice(object.start, object.end);
}

function decodeStream(buffer: Uint8Array, stream: StreamLocator): string | null {
  const raw = Buffer.from(buffer.subarray(stream.dataStart, stream.dataEnd));
  if (/\/FlateDecode/.test(stream.header)) {
    try {
      return inflateSync(raw).toString('latin1');
    } catch {
      return null;
    }
  }
  if (/\/Filter/.test(stream.header)) return null;
  return raw.toString('latin1');
}

/** The literal strings of one content stream, one drawn line per run of text on a new position. */
function extractText(content: string): string {
  const lines: string[] = [];
  let current = '';
  const flush = (): void => {
    const line = current.replace(/\s+/g, ' ').trim();
    if (line.length > 0) lines.push(line);
    current = '';
  };
  for (const block of content.match(/BT[\s\S]*?ET/g) ?? []) {
    for (const token of block.match(CONTENT_TOKEN) ?? []) {
      if (token.startsWith('(')) current += decodePdfString(token.slice(1, -1));
      else if (token.startsWith('<')) current += decodeHexString(token.slice(1, -1));
      else flush();
    }
    flush();
  }
  return lines.join('\n');
}

function decodePdfString(value: string): string {
  return value.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_whole, escape: string) => {
    switch (escape) {
      case 'n':
        return '\n';
      case 'r':
        return '\r';
      case 't':
        return '\t';
      case 'b':
        return '\b';
      case 'f':
        return '\f';
      case '(':
        return '(';
      case ')':
        return ')';
      case '\\':
        return '\\';
      default:
        return String.fromCharCode(Number.parseInt(escape, 8));
    }
  });
}

function decodeHexString(value: string): string {
  const digits = value.replace(/\s+/g, '');
  if (digits.length % 2 !== 0) return '';
  const characters: string[] = [];
  for (let index = 0; index < digits.length; index += 2) {
    characters.push(String.fromCharCode(Number.parseInt(digits.slice(index, index + 2), 16)));
  }
  return characters.join('');
}

function splitLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0);
}

function describe(
  pages: readonly PdfPage[],
  structure: PdfStructure,
  skippedStreams: number,
): string {
  if (pages.length === 0) {
    return 'no page could be read: the page tree and the stream scan both came up empty';
  }
  const readable = pages.filter((page) => page.text.length > 0).length;
  const parts = [`${readable} of ${pages.length} page(s) carry readable text`];
  if (structure === 'stream-order') {
    parts.push('the page tree could not be resolved, so pages are numbered in stream order');
  }
  if (skippedStreams > 0) {
    parts.push(`${skippedStreams} stream(s) used a filter this reader does not decode`);
  }
  return parts.join('; ');
}
