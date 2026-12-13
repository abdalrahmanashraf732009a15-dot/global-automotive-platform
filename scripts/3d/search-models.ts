/**
 * Find candidate car models on the free 3D platforms (M1 WP7).
 *
 * Sources:
 *   Sketchfab   https://api.sketchfab.com/v3/search  (public, no token needed)
 *   Poly Pizza  https://api.poly.pizza/v1.1          (needs an API key)
 *
 * Poly Pizza returns an empty list and a note in the output when no key is set:
 * it refuses every request with 401 without one, and inventing results would be
 * worse than an empty source. Set POLY_PIZZA_API_KEY to turn it on.
 *
 * Sketchfab search is anonymous. Downloading a model to check whether it really
 * has an interior needs an account token: put it in SKETCHFAB_TOKEN, never in a
 * file and never in a message. The token is only read here, never written
 * anywhere, and never printed.
 *
 *   node --experimental-strip-types scripts/3d/search-models.ts \
 *     --brand bmw --model m3 --out data/3d-candidates/bmw-m3/all-candidates.json
 *
 *   # then, for models that were already searched, verify the interior for real
 *   # by downloading the GLB and reading its node and material names:
 *   node --experimental-strip-types scripts/3d/search-models.ts \
 *     --verify-uids uid1,uid2 --in data/3d-candidates/bmw-m3/all-candidates.json
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { normalizeSketchfabLicense, type License } from './licenses-check.ts';

export type ModelSource = 'sketchfab' | 'poly-pizza';

export interface InteriorEvidence {
  /** metadata = name, tags or description mention it; glb-node-names = seen in the downloaded file. */
  source: 'metadata' | 'glb-node-names' | 'none';
  matches: string[];
  checkedAt?: string;
}

export interface ModelCandidate {
  source: ModelSource;
  url: string;
  title: string;
  license: License;
  licenseLabel: string;
  price: number;
  hasInterior: boolean;
  hasMaterials: boolean;
  /** Triangles, as the source reports them. */
  polygons: number;
  thumbnail: string;
  uid?: string;
  author?: string;
  vertexCount?: number;
  materialCount?: number;
  textureCount?: number;
  likeCount?: number;
  viewCount?: number;
  downloadCount?: number;
  publishedAt?: string;
  tags?: string[];
  interiorEvidence: InteriorEvidence;
  glbBytes?: number;
  fetchedAt: string;
}

export interface CandidateFile {
  brand: string;
  model: string;
  generatedAt: string;
  queries: string[];
  sourceNotes: Record<string, string>;
  candidates: ModelCandidate[];
}

const INTERIOR_WORDS = [
  'interior',
  'dashboard',
  'cockpit',
  'steering wheel',
  'door panel',
  'seats',
];
const INTERIOR_NAME = /interior|dashboard|cockpit|steer|seat|door.?panel|console|gauge/i;

interface SketchfabThumbnail {
  width: number;
  url: string;
}

interface SketchfabLicense {
  label?: string;
  slug?: string;
}

interface SketchfabModel {
  uid: string;
  name: string;
  viewerUrl: string;
  isDownloadable?: boolean;
  license?: SketchfabLicense;
  faceCount?: number;
  vertexCount?: number;
  textureCount?: number;
  materialCount?: number;
  price?: number | null;
  likeCount?: number;
  viewCount?: number;
  downloadCount?: number;
  publishedAt?: string;
  description?: string;
  tags?: { name: string }[];
  thumbnails?: { images?: SketchfabThumbnail[] };
  user?: { displayName?: string; username?: string };
  archives?: Record<string, unknown>;
}

function now(): string {
  return new Date().toISOString().replace(/\.\d+Z$/, 'Z');
}

async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(url, {
    headers: { 'user-agent': 'vision-wp7-model-search/1.0', ...headers },
  });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

function largestThumbnail(model: SketchfabModel): string {
  const images = model.thumbnails?.images ?? [];
  const sorted = [...images].sort((a, b) => b.width - a.width);
  return sorted[0]?.url ?? '';
}

function metadataInterior(model: SketchfabModel): InteriorEvidence {
  const haystack = [model.name, ...(model.tags ?? []).map((t) => t.name), model.description ?? '']
    .join(' ')
    .toLowerCase();
  const matches = INTERIOR_WORDS.filter((word) => haystack.includes(word));
  return { source: matches.length > 0 ? 'metadata' : 'none', matches };
}

export function toCandidate(model: SketchfabModel, fetchedAt: string): ModelCandidate {
  const license = normalizeSketchfabLicense(model.license?.label, model.license?.slug);
  const downloadable = model.isDownloadable !== false && Boolean(model.archives?.glb);
  const interior = metadataInterior(model);
  return {
    source: 'sketchfab',
    url: model.viewerUrl,
    title: model.name,
    license: downloadable ? license : 'VIEW-ONLY',
    licenseLabel: model.license?.label ?? 'none',
    price: typeof model.price === 'number' ? model.price : 0,
    hasInterior: interior.source !== 'none',
    hasMaterials: (model.materialCount ?? 0) > 0,
    polygons: model.faceCount ?? 0,
    thumbnail: largestThumbnail(model),
    uid: model.uid,
    author: model.user?.displayName ?? model.user?.username,
    vertexCount: model.vertexCount,
    materialCount: model.materialCount,
    textureCount: model.textureCount,
    likeCount: model.likeCount,
    viewCount: model.viewCount,
    downloadCount: model.downloadCount,
    publishedAt: model.publishedAt,
    tags: (model.tags ?? []).map((tag) => tag.name),
    interiorEvidence: interior,
    fetchedAt,
  };
}

/** One search per licence we accept, so the results are already the usable ones. */
export async function searchSketchfab(query: string, count: number): Promise<SketchfabModel[]> {
  const seen = new Map<string, SketchfabModel>();
  for (const license of ['cc0', 'by', 'by-sa']) {
    const url =
      'https://api.sketchfab.com/v3/search?type=models&downloadable=true' +
      `&license=${license}&count=${count}&q=${encodeURIComponent(query)}`;
    const page = await getJson<{ results?: SketchfabModel[] }>(url);
    for (const model of page.results ?? []) seen.set(model.uid, model);
  }
  return [...seen.values()];
}

export async function fetchDetail(uid: string): Promise<SketchfabModel> {
  return getJson<SketchfabModel>(`https://api.sketchfab.com/v3/models/${uid}`);
}

export interface PolyPizzaResult {
  candidates: ModelCandidate[];
  note: string;
}

/**
 * Poly Pizza needs an API key. Without one every request answers 401, so this
 * returns an empty list and says why instead of pretending to have searched.
 */
export async function searchPolyPizza(
  query: string,
  apiKey: string | undefined,
  fetchedAt: string,
): Promise<PolyPizzaResult> {
  if (!apiKey) {
    return {
      candidates: [],
      note: 'no POLY_PIZZA_API_KEY set: the API answers 401 without a key, so this source returned nothing',
    };
  }
  const url = `https://api.poly.pizza/v1.1/search/${encodeURIComponent(query)}`;
  const page = await getJson<{ results?: Record<string, unknown>[] }>(url, {
    'x-auth-token': apiKey,
  });
  const candidates = (page.results ?? []).map((item) => {
    const record = item as {
      Title?: string;
      Download?: string;
      Licence?: string;
      Triangles?: number;
      Thumbnail?: string;
      Slug?: string;
    };
    return {
      source: 'poly-pizza' as const,
      url: record.Download ?? record.Slug ?? 'https://poly.pizza',
      title: record.Title ?? 'untitled',
      license:
        (record.Licence ?? 'UNKNOWN') === 'CC-BY' ? ('CC-BY' as License) : ('UNKNOWN' as License),
      licenseLabel: record.Licence ?? 'unknown',
      price: 0,
      hasInterior: false,
      hasMaterials: true,
      polygons: record.Triangles ?? 0,
      thumbnail: record.Thumbnail ?? '',
      interiorEvidence: { source: 'none' as const, matches: [] },
      fetchedAt,
    };
  });
  return { candidates, note: `Poly Pizza answered with ${candidates.length} results` };
}

export interface InteriorCheck {
  found: boolean;
  matches: string[];
  glbBytes: number;
}

/**
 * Download the GLB and look at what is inside it. A car with an interior has
 * nodes, meshes or materials named for it; a shell does not. This is the only
 * way to answer the question without opening the viewer by hand.
 */
export async function verifyInterior(uid: string, token: string): Promise<InteriorCheck> {
  const links = await getJson<Record<string, { url?: string; size?: number }>>(
    `https://api.sketchfab.com/v3/models/${uid}/download`,
    { authorization: `Token ${token}` },
  );
  const glb = links.glb?.url;
  if (!glb) throw new Error(`model ${uid} has no GLB archive`);
  const response = await fetch(glb);
  if (!response.ok) throw new Error(`the GLB download answered ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 20 || buffer.readUInt32LE(0) !== 0x46546c67)
    throw new Error('the download is not a GLB');

  const jsonLength = buffer.readUInt32LE(12);
  const doc = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8')) as {
    nodes?: { name?: string }[];
    meshes?: { name?: string }[];
    materials?: { name?: string }[];
  };
  const names = [...(doc.nodes ?? []), ...(doc.meshes ?? []), ...(doc.materials ?? [])]
    .map((item) => item.name ?? '')
    .filter((name) => name.length > 0);
  const matches = names.filter((name) => INTERIOR_NAME.test(name)).slice(0, 12);
  return { found: matches.length > 0, matches, glbBytes: buffer.length };
}

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith('--')) continue;
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) out[key.slice(2)] = 'true';
    else {
      out[key.slice(2)] = value;
      i += 1;
    }
  }
  return out;
}

export async function main(argv: string[]): Promise<number> {
  const args = parseArgs(argv);
  const fetchedAt = now();

  if (args['verify-uids']) {
    const file = args.in;
    if (!file) throw new Error('--verify-uids needs --in <all-candidates.json>');
    const token = process.env.SKETCHFAB_TOKEN;
    if (!token) throw new Error('--verify-uids needs SKETCHFAB_TOKEN in the environment');
    const record = JSON.parse(readFileSync(file, 'utf8')) as CandidateFile;
    const wanted = new Set(args['verify-uids'].split(',').map((uid) => uid.trim()));
    for (const candidate of record.candidates) {
      if (!candidate.uid || !wanted.has(candidate.uid)) continue;
      const check = await verifyInterior(candidate.uid, token);
      candidate.hasInterior = check.found;
      candidate.glbBytes = check.glbBytes;
      candidate.interiorEvidence = {
        source: check.found ? 'glb-node-names' : 'none',
        matches: check.matches,
        checkedAt: now(),
      };
      console.log(
        `${candidate.uid}  ${check.found ? 'interior found' : 'no interior nodes'}  ` +
          `${check.glbBytes} bytes  ${check.matches.slice(0, 4).join(', ')}`,
      );
    }
    record.generatedAt = now();
    writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
    return 0;
  }

  const brand = args.brand;
  const model = args.model;
  const query = args.query ?? `${brand ?? ''} ${model ?? ''}`.trim();
  const out =
    args.out ?? (brand && model ? `data/3d-candidates/${brand}-${model}/all-candidates.json` : '');
  if (!query || !out) throw new Error('need --brand and --model (or --query and --out)');

  const count = Number(args.count ?? 24);
  const models = await searchSketchfab(query, count);
  const candidates: ModelCandidate[] = [];
  for (const summary of models) {
    try {
      const detail = await fetchDetail(summary.uid);
      candidates.push(toCandidate({ ...summary, ...detail }, fetchedAt));
    } catch (error) {
      candidates.push(toCandidate(summary, fetchedAt));
      console.error(`detail for ${summary.uid} failed: ${(error as Error).message}`);
    }
  }

  const poly = await searchPolyPizza(query, process.env.POLY_PIZZA_API_KEY, fetchedAt);
  candidates.push(...poly.candidates);

  const file: CandidateFile = {
    brand: brand ?? '',
    model: model ?? '',
    generatedAt: fetchedAt,
    queries: [query],
    sourceNotes: {
      sketchfab: `${models.length} downloadable models for "${query}", enriched with /v3/models detail`,
      'poly-pizza': poly.note,
    },
    candidates,
  };
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(file, null, 2)}\n`);
  console.log(`${out}: ${candidates.length} candidates for "${query}"`);
  return 0;
}

if (process.argv[1] && process.argv[1].endsWith('search-models.ts')) {
  main(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      console.error(`search-models: ${(error as Error).message}`);
      process.exit(1);
    });
}
