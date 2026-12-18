/**
 * Builds `data/egypt/sources.json` — the manifest — from the archived page text.
 *
 * The registry is derived, never hand-written: every entry is one archived page, and the url,
 * the retrieval date, the page title and the route come from that file's own header, while the
 * sha256, the size and the line count are computed from its bytes. The page text itself is not
 * in the repository (order 066): point EGYPT_SNAPSHOT_ARCHIVE at the directory it was moved to.
 *
 *   EGYPT_SNAPSHOT_ARCHIVE=/path/to/egypt-snapshots-20261218 \
 *     tsx scripts/ingestion/egypt-catalog/sources.ts
 */
import { createHash } from 'node:crypto';
import { statSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_BRANDS, slugOf, sourceIdOf } from './brands.js';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const DATA = join(ROOT, 'data', 'egypt');
/* The page text is no longer in the tree (order 066). This tool now reads the archive the
   manifest names, so the registry can still be derived from the pages themselves: set
   EGYPT_SNAPSHOT_ARCHIVE to the directory the snapshots were moved to. */
const SNAPSHOTS = process.env.EGYPT_SNAPSHOT_ARCHIVE ?? join(DATA, 'snapshots');
const ARCHIVE_LABEL = process.env.EGYPT_SNAPSHOT_ARCHIVE_LABEL ?? 'egypt-snapshots-20261218';

export interface SourceRecord {
  id: string;
  brand: string;
  manufacturer: string;
  url: string;
  page_title: string;
  retrieved_at: string;
  transport: string;
  snapshot_sha256: string;
  snapshot_bytes: number;
  snapshot_lines: number;
  archive: string;
  terms: { reading: string; checked_at: string; note: string };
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
  for (const file of readdirSync(SNAPSHOTS)
    .filter((f) => f.endsWith('.txt'))
    .sort()) {
    const id = file.replace(/\.txt$/, '');
    const header = readSnapshotHeader(join(SNAPSHOTS, file));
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
      snapshot_sha256: createHash('sha256')
        .update(readFileSync(join(SNAPSHOTS, file)))
        .digest('hex'),
      snapshot_bytes: statSync(join(SNAPSHOTS, file)).size,
      snapshot_lines: readFileSync(join(SNAPSHOTS, file), 'utf8').split('\n').length,
      archive: `${ARCHIVE_LABEL}/${file}`,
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
