/**
 * The WP58 catalogue run: read every brand's Egyptian page, keep a snapshot, and write the
 * candidate names a person then selects from.
 *
 *   tsx scripts/ingestion/egypt-catalog/run.ts --fetch                 every brand with a url
 *   tsx scripts/ingestion/egypt-catalog/run.ts --fetch --brand Toyota  one brand
 *   tsx scripts/ingestion/egypt-catalog/run.ts --from /tmp/fetched     pages already fetched
 *
 * `--from` takes one file per brand, named `<brand>.txt`, holding the page text as the agent's
 * fetch tool returned it. It exists because a few dealer sites answer 403 to this network and
 * 200 to the fetch tool's; the snapshot records which route a page arrived by, and nothing
 * else about the pipeline changes.
 *
 * A brand is read from its range page, or — when the range page is client-rendered and the
 * names only exist on per-model pages — from each page in `modelPages`, one snapshot per page.
 * Those brands get one source per model page, so a row cites the page its own name is on.
 *
 * What it writes:
 *   $EGYPT_SNAPSHOT_ARCHIVE/<source-id>.txt       the page text, with url, date and route.
 *                                                 Outside the repository on purpose (order 066):
 *                                                 the tree keeps the manifest and the line
 *                                                 numbers, never the page itself.
 *   .cache/egypt-catalog/candidates/<brand>.json  every candidate name, with its evidence line
 *   .cache/egypt-catalog/run.json                 one row per page: read, refused, or failed
 *
 * What it does not do: decide which candidate is a model. That selection is the reviewed file
 * `data/egypt/models/<brand>.json`, and `validate.ts` refuses any row whose name is not
 * printed in the snapshot its source names.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_BRANDS, slugOf, sourceIdOf, type BrandSource } from './brands.js';
import {
  extractCandidates,
  fetchPage,
  fetchRobots,
  htmlToText,
  robotsAllows,
  snapshotText,
  writeSnapshot,
  type Candidate,
} from './agent-scraper.js';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const CACHE = join(ROOT, '.cache', 'egypt-catalog');

export const RETRIEVED_AT = '2026-12-16';

export interface PageRun {
  brand: string;
  sourceId: string;
  url: string;
  outcome: 'read' | 'refused' | 'failed' | 'provided';
  detail: string;
  candidates: number;
}

export interface BrandRun {
  brand: string;
  url: string | null;
  outcome: 'read' | 'refused' | 'failed' | 'not-attempted';
  detail: string;
  candidates: number;
  pages: PageRun[];
}

interface Target {
  url: string;
  sourceId: string;
}

function arg(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

const fromDir = arg('--from');
const onlyBrand = arg('--brand');
const fetchMode = process.argv.includes('--fetch');

function brandsToRun(): BrandSource[] {
  const list = onlyBrand ? ALL_BRANDS.filter((b) => b.brand === onlyBrand) : ALL_BRANDS;
  if (!list.length) throw new Error(`no brand matches --brand ${onlyBrand}`);
  return list;
}

function targetsOf(brand: BrandSource): Target[] {
  if (brand.modelPages?.length) {
    return brand.modelPages.map((url) => {
      // The last path segment names the page, except where the site ends a url in an id
      // (/cars/zr-v/23) or repeats the brand in the slug (/models/toyota-camry).
      const segments = new URL(url).pathname
        .split('/')
        .filter(Boolean)
        .map((part) => part.replace(/\.[a-z]+$/i, ''));
      const named = [...segments].reverse().find((part) => !/^\d+$/.test(part)) ?? '';
      const segment = named.startsWith(`${slugOf(brand.brand)}-`)
        ? named.slice(slugOf(brand.brand).length + 1)
        : named;
      return { url, sourceId: `${slugOf(brand.brand)}-${slugOf(segment)}-eg` };
    });
  }
  return brand.url ? [{ url: brand.url, sourceId: sourceIdOf(brand.brand) }] : [];
}

/** Reads a page that was fetched elsewhere (the agent's fetch tool) and kept as text. */
function providedPage(path: string): string {
  const raw = readFileSync(path, 'utf8');
  const marker = '--- page text ---';
  const at = raw.indexOf(marker);
  return at >= 0 ? raw.slice(at + marker.length).replace(/^\n/, '') : raw;
}

function parseProvided(text: string): {
  title: string;
  headings: { level: number; text: string; line: string }[];
} {
  const lines = text.split('\n');
  const headings = lines
    .map((line) => /^(#{1,6})\s+(.*)$/.exec(line.trim()))
    .filter((m): m is RegExpExecArray => Boolean(m))
    .map((m) => ({ level: m[1].length, text: m[2].trim(), line: `${m[1]} ${m[2].trim()}` }));
  const first = lines.find((l) => l.trim());
  return { title: first ? first.replace(/^#+\s*/, '').trim() : '', headings };
}

export async function run(): Promise<BrandRun[]> {
  const results: BrandRun[] = [];
  const robotsCache = new Map<string, { text: string | null; error?: string }>();
  mkdirSync(join(CACHE, 'candidates'), { recursive: true });
  const archive = snapshotArchive();
  if (!archive) {
    console.error(
      'run: set EGYPT_SNAPSHOT_ARCHIVE to a directory outside this repository. Page text does ' +
        'not go in the tree (order 066); the manifest and the line numbers are what it keeps.',
    );
    process.exit(1);
  }
  mkdirSync(archive, { recursive: true });

  for (const brand of brandsToRun()) {
    const targets = targetsOf(brand);
    const brandSlug = brand.brand.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (!targets.length) {
      results.push({
        brand: brand.brand,
        url: null,
        outcome: 'not-attempted',
        detail: brand.note ?? 'no source page',
        candidates: 0,
        pages: [],
      });
      continue;
    }

    const pageRuns: PageRun[] = [];
    const candidates: (Candidate & { source_id: string })[] = [];

    for (const target of targets) {
      const perSource = fromDir ? join(fromDir, `${target.sourceId}.txt`) : '';
      const perBrand = fromDir ? join(fromDir, `${brandSlug}.txt`) : '';
      const provided = perSource && existsSync(perSource) ? perSource : perBrand;
      let text = '';
      let title = '';
      let transport: 'direct-http' | 'agent-fetch' = 'direct-http';
      let detail = '';
      const outcome: PageRun['outcome'] = 'read';

      if (provided && existsSync(provided)) {
        text = providedPage(provided);
        // A provided file is already page text: the fetch tool converted the html, so it is
        // read as markdown headings and never re-parsed as html.
        const parsed = parseProvided(text);
        title = parsed.title;
        transport = 'agent-fetch';
        detail = `read through the agent fetch tool (${provided})`;
        candidates.push(
          ...extractCandidates(
            { title, text, headings: parsed.headings, links: [] },
            brand.brand,
            target.url,
          ).map((c) => ({ ...c, source_id: target.sourceId })),
        );
      } else if (fetchMode) {
        const origin = new URL(target.url).origin;
        if (!robotsCache.has(origin)) robotsCache.set(origin, await fetchRobots(target.url));
        const robots = robotsCache.get(origin)!;
        if (robots.text === null) {
          pageRuns.push({
            brand: brand.brand,
            sourceId: target.sourceId,
            url: target.url,
            outcome: 'refused',
            detail: robots.error ?? 'robots.txt unreadable',
            candidates: 0,
          });
          continue;
        }
        const decision = robotsAllows(robots.text, new URL(target.url).pathname);
        if (!decision.allowed) {
          pageRuns.push({
            brand: brand.brand,
            sourceId: target.sourceId,
            url: target.url,
            outcome: 'refused',
            detail: `robots.txt: ${decision.reason}`,
            candidates: 0,
          });
          continue;
        }
        try {
          const page = await fetchPage(target.url);
          if (page.status !== 200) {
            pageRuns.push({
              brand: brand.brand,
              sourceId: target.sourceId,
              url: target.url,
              outcome: 'failed',
              detail: `page answered ${page.status}`,
              candidates: 0,
            });
            continue;
          }
          const parsed = htmlToText(page.html);
          text = parsed.text;
          title = parsed.title;
          detail = `read directly; robots.txt: ${decision.reason}`;
          candidates.push(
            ...extractCandidates(parsed, brand.brand, page.url).map((c) => ({
              ...c,
              source_id: target.sourceId,
            })),
          );
        } catch (error) {
          pageRuns.push({
            brand: brand.brand,
            sourceId: target.sourceId,
            url: target.url,
            outcome: 'failed',
            detail: (error as Error).message,
            candidates: 0,
          });
          continue;
        }
      } else {
        continue;
      }

      writeSnapshot(
        join(archive, `${target.sourceId}.txt`),
        snapshotText({ url: target.url, retrievedAt: RETRIEVED_AT, title, transport, text }),
      );
      pageRuns.push({
        brand: brand.brand,
        sourceId: target.sourceId,
        url: target.url,
        outcome: transport === 'agent-fetch' ? 'provided' : outcome,
        detail,
        candidates: 0,
      });
    }

    if (pageRuns.length) {
      writeFileSync(
        join(CACHE, 'candidates', `${brandSlug}.json`),
        `${JSON.stringify({ brand: brand.brand, url: brand.url, candidates }, null, 2)}\n`,
        'utf8',
      );
    }

    const read = pageRuns.filter((p) => p.outcome === 'read' || p.outcome === 'provided');
    const refused = pageRuns.filter((p) => p.outcome === 'refused');
    const failed = pageRuns.filter((p) => p.outcome === 'failed');
    results.push({
      brand: brand.brand,
      url: brand.url,
      outcome: read.length
        ? 'read'
        : refused.length
          ? 'refused'
          : failed.length
            ? 'failed'
            : 'not-attempted',
      detail: read.length
        ? `${read.length} page(s) read`
        : (refused[0]?.detail ?? failed[0]?.detail ?? 'nothing attempted'),
      candidates: candidates.length,
      pages: pageRuns.map((p) => ({
        ...p,
        candidates: candidates.filter((c) => c.source_id === p.sourceId).length,
      })),
    });
  }

  writeFileSync(
    join(CACHE, 'run.json'),
    `${JSON.stringify({ retrieved_at: RETRIEVED_AT, results }, null, 2)}\n`,
    'utf8',
  );
  return results;
}

/** The directory the page text goes to. Never the repository: order 066. */
function snapshotArchive(): string | undefined {
  return process.env.EGYPT_SNAPSHOT_ARCHIVE;
}

async function main(): Promise<void> {
  const results = await run();
  for (const row of results) {
    if (row.outcome === 'not-attempted' && !row.url) {
      console.log(`${row.outcome.padEnd(13)} ${row.brand.padEnd(14)}   0  ${row.detail}`);
      continue;
    }
    console.log(
      `${row.outcome.padEnd(13)} ${row.brand.padEnd(14)} ${String(row.candidates).padStart(3)}  ${row.detail}`,
    );
    for (const page of row.pages) {
      if (row.pages.length > 1) {
        console.log(
          `                └ ${page.outcome.padEnd(9)} ${String(page.candidates).padStart(3)} ${page.url}`,
        );
      }
    }
  }
  const read = results.filter((r) => r.outcome === 'read');
  console.log(
    `\n${read.length} brands read, ${results.filter((r) => r.outcome === 'refused').length} refused, ` +
      `${results.filter((r) => r.outcome === 'failed').length} failed, ` +
      `${results.filter((r) => r.outcome === 'not-attempted').length} with no page`,
  );
  const archive = snapshotArchive();
  console.log(
    archive
      ? `snapshots: ${readdirSync(archive).length} files in ${archive} (outside the tree)`
      : 'snapshots: none written — EGYPT_SNAPSHOT_ARCHIVE is not set',
  );
}

if (process.argv[1] && process.argv[1].endsWith('run.ts')) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
