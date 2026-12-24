/**
 * A dependency-free text extractor for PDFs, for the source documents this project cites.
 *
 * It does one job: pull the literal strings out of a PDF's content streams so a reviewer can
 * check a number against the document that printed it. It is not a PDF library. It handles the
 * two cases that cover most manufacturer spec sheets (uncompressed streams and FlateDecode
 * streams, simple string encodings), refuses encrypted files, and reports how much it could not
 * decode instead of pretending. No fact is ever taken from it without a person reading the page.
 */
import { deflateSync, inflateSync } from 'node:zlib';

export interface ParsedPdf {
  pageCount: number;
  /** Streams whose text we could read. */
  decodedStreams: number;
  /** Streams we saw but could not decode (unsupported filter, object stream, damaged). */
  skippedStreams: number;
  encrypted: boolean;
  text: string;
  textLength: number;
  note: string;
}

export function parsePdf(buffer: Uint8Array): ParsedPdf {
  const latin1 = Buffer.from(buffer).toString('latin1');
  if (!latin1.startsWith('%PDF-')) {
    throw new Error('not a PDF: the file does not start with %PDF-');
  }
  const encrypted = /\/Encrypt\s/.test(latin1);
  const pageCount = (latin1.match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  if (encrypted) {
    return {
      pageCount,
      decodedStreams: 0,
      skippedStreams: 0,
      encrypted: true,
      text: '',
      textLength: 0,
      note: 'encrypted PDF: refusing to guess, no text extracted',
    };
  }

  const chunks: string[] = [];
  let decodedStreams = 0;
  let skippedStreams = 0;
  const streamPattern = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = streamPattern.exec(latin1)) !== null) {
    const start = match.index + match[0].length;
    const end = latin1.indexOf('endstream', start);
    if (end < 0) {
      break;
    }
    const header = latin1.slice(Math.max(0, match.index - 400), match.index);
    const raw = Buffer.from(buffer.subarray(start, end));
    let content: Buffer | null = null;
    if (/\/FlateDecode/.test(header)) {
      try {
        content = inflateSync(raw);
      } catch {
        content = null;
      }
    } else if (!/\/Filter/.test(header)) {
      content = raw;
    }
    if (!content) {
      skippedStreams += 1;
      streamPattern.lastIndex = end;
      continue;
    }
    const text = extractText(content.toString('latin1'));
    if (text.length > 0) {
      decodedStreams += 1;
      chunks.push(text);
    }
    streamPattern.lastIndex = end;
  }

  const text = chunks
    .join('\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
  return {
    pageCount,
    decodedStreams,
    skippedStreams,
    encrypted: false,
    text,
    textLength: text.length,
    note:
      skippedStreams > 0
        ? `${skippedStreams} stream(s) used a filter this parser does not decode`
        : 'every content stream decoded',
  };
}

/** Pulls the literal strings out of one content stream, in reading order. */
function extractText(content: string): string {
  const parts: string[] = [];
  for (const block of content.match(/BT[\s\S]*?ET/g) ?? []) {
    for (const literal of block.match(/\((?:\\[\s\S]|[^\\()])*\)/g) ?? []) {
      parts.push(decodePdfString(literal.slice(1, -1)));
    }
    for (const hex of block.match(/<([0-9A-Fa-f\s]+)>/g) ?? []) {
      const digits = hex.slice(1, -1).replace(/\s+/g, '');
      if (digits.length % 2 === 0) {
        parts.push(
          digits
            .match(/.{2}/g)!
            .map((pair) => String.fromCharCode(Number.parseInt(pair, 16)))
            .join(''),
        );
      }
    }
  }
  return parts.join(' ').trim();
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

/**
 * Builds a one-page PDF in memory with a Flate-compressed content stream. Used by
 * `ingest-nhtsa.ts --verify-clients` to prove the parser reads a real PDF structure without
 * needing the network, and to keep that check deterministic.
 */
export function buildProbePdf(text: string): Buffer {
  const content = Buffer.from(`BT /F1 12 Tf 72 720 Td (${text.replace(/[()\\]/g, '\\$&')}) Tj ET`);
  const compressed = deflateSync(content);
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n',
    `4 0 obj\n<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`,
    'endstream\nendobj\n',
  ];
  const head = '%PDF-1.4\n';
  const parts = [
    Buffer.from(head, 'latin1'),
    Buffer.from(objects[0] + objects[1] + objects[2], 'latin1'),
    Buffer.from(objects[3], 'latin1'),
    compressed,
    Buffer.from(objects[4], 'latin1'),
  ];
  return Buffer.concat(parts);
}
