/**
 * Builds `data/egypt/sources.json` — the catalogue's source manifest — from the evidence files
 * held outside the repository.
 *
 * The page text itself is not in the tree: the catalogue keeps, for each source, its url, its
 * retrieval date, how it was read, and the sha256, byte size and line count of the evidence file
 * that was read. The evidence files live in `EGYPT_EVIDENCE_DIR` (default
 * `.cache/egypt-evidence`, git-ignored), so a reviewer holding a copy can hash it and land on the
 * same line a row cites.
 *
 * The registry is derived, never hand-written: every entry is one evidence file, and the url, the
 * retrieval date, the page title and the route come from that file's own header.
 *
 *   tsx scripts/ingestion/egypt-catalog/sources.ts
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_BRANDS, slugOf, sourceIdOf } from './brands.js';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const DATA = join(ROOT, 'data', 'egypt');
/** Where the page text lives. Outside the tree: the catalogue cites it, it does not carry it. */
export const EVIDENCE_DIR =
  process.env.EGYPT_EVIDENCE_DIR ?? join(ROOT, '.cache', 'egypt-evidence');

export interface EvidenceFile {
  /** sha256 of the evidence file exactly as it was read. The file itself is not in the tree. */
  sha256: string;
  bytes: number;
  /** Lines of page text, so a row's `evidence_line` can be checked without the text. */
  lines: number;
  media_type: string;
  note: string;
}

export interface SourceRecord {
  id: string;
  brand: string;
  manufacturer: string;
  url: string;
  page_title: string;
  retrieved_at: string;
  transport: string;
  evidence: EvidenceFile;
  terms: { reading: string; checked_at: string; note: string };
}

const EVIDENCE_NOTE =
  'The page text this row was read from is kept outside the repository. The hash identifies the ' +
  'exact file that was read; it is not in the tree.';

/** sha256, byte size and page-text line count of one evidence file. */
export function evidenceOf(path: string): EvidenceFile {
  const raw = readFileSync(path, 'utf8');
  const at = raw.indexOf('--- page text ---');
  const body = at >= 0 ? raw.slice(at + '--- page text ---'.length) : raw;
  return {
    sha256: createHash('sha256').update(raw, 'utf8').digest('hex'),
    bytes: Buffer.byteLength(raw, 'utf8'),
    lines: body.replace(/^\n/, '').split('\n').length,
    media_type: 'text/plain',
    note: EVIDENCE_NOTE,
  };
}

const TERMS_NOTE =
  'The page is a dealer or manufacturer publication with no licence granting reuse. Only the model ' +
  'name the page prints and the fact that the model is sold in Egypt are recorded; no text, image ' +
  'or logo is copied. Same licence reading as the seed sources (packages/db/seed/vehicles.json).';

/** The brand a source id belongs to, from the registry's own url list. */
function brandFor(sourceId: string): { brand: string; manufacturer: string } | null {
  for (const entry of ALL_BRANDS) {
    if (sourceIdOf(entry.brand) === sourceId) {
      return { brand: entry.brand, manufacturer: entry.manufacturer };
    }
    for (const page of entry.modelPages ?? []) {
      const segments = new URL(page).pathname
        .split('/')
        .filter(Boolean)
        .map((part) => part.replace(/\.[a-z]+$/i, ''));
      const named = [...segments].reverse().find((part) => !/^\d+$/.test(part)) ?? '';
      const brandSlug = slugOf(entry.brand);
      const segment = named.startsWith(`${brandSlug}-`) ? named.slice(brandSlug.length + 1) : named;
      if (`${brandSlug}-${slugOf(segment)}-eg` === sourceId) {
        return { brand: entry.brand, manufacturer: entry.manufacturer };
      }
    }
  }
  // A snapshot kept from a page whose brand was dropped from the registry: fall back to the
  // longest brand slug that prefixes the id, so the source still says who published it.
  const byPrefix = [...ALL_BRANDS]
    .map((entry) => ({ entry, slug: slugOf(entry.brand) }))
    .filter(({ slug }) => sourceId.startsWith(`${slug}-`))
    .sort((a, b) => b.slug.length - a.slug.length)[0];
  return byPrefix
    ? { brand: byPrefix.entry.brand, manufacturer: byPrefix.entry.manufacturer }
    : null;
}

export function readSnapshotHeader(path: string): Record<string, string> {
  const raw = readFileSync(path, 'utf8');
  const at = raw.indexOf('--- page text ---');
  const header = at >= 0 ? raw.slice(0, at) : raw;
  const fields: Record<string, string> = {};
  for (const line of header.split('\n')) {
    const match = /^#\s*([a-z_]+):\s*(.*)$/.exec(line);
    if (match) fields[match[1]] = match[2].trim();
  }
  return fields;
}

export function buildRegistry(): {
  retrieved_at: string;
  market: { code: string; name: string };
  sources: SourceRecord[];
} {
  const sources: SourceRecord[] = [];
  for (const file of readdirSync(EVIDENCE_DIR)
    .filter((f) => f.endsWith('.txt'))
    .sort()) {
    const id = file.replace(/\.txt$/, '');
    const path = join(EVIDENCE_DIR, file);
    const header = readSnapshotHeader(path);
    const owner = brandFor(id);
    if (!owner) throw new Error(`snapshot ${file} belongs to no brand in the registry`);
    sources.push({
      id,
      brand: owner.brand,
      manufacturer: owner.manufacturer,
      url: header.url ?? '',
      page_title: header.page_title ?? '',
      retrieved_at: header.retrieved_at ?? '',
      transport: header.transport ?? '',
      evidence: evidenceOf(path),
      terms: {
        reading: 'proprietary-source',
        checked_at: header.retrieved_at ?? '',
        note: TERMS_NOTE,
      },
    });
  }
  return {
    retrieved_at: sources.reduce(
      (latest, s) => (s.retrieved_at > latest ? s.retrieved_at : latest),
      '',
    ),
    market: { code: 'EG', name: 'Egypt' },
    sources,
  };
}

function main(): void {
  const registry = buildRegistry();
  writeFileSync(join(DATA, 'sources.json'), `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
  const brands = new Set(registry.sources.map((s) => s.brand));
  console.log(
    `${registry.sources.length} sources across ${brands.size} brands -> data/egypt/sources.json`,
  );
}

if (process.argv[1] && process.argv[1].endsWith('sources.ts')) main();
