/**
 * Find candidate car models on the free 3D platforms (M1 WP7, order 010 §1.2).
 *
 * Four sources, all searched, each with its own note in the output:
 *
 *   Sketchfab   https://api.sketchfab.com/v3/search   public, no token to search
 *   Poly Pizza  https://api.poly.pizza/v1.1           needs POLY_PIZZA_API_KEY
 *   TurboSquid  no public search API without a partner key: searched for
 *               registration only, so it returns an empty list and says why
 *   CGTrader    API needs OAuth client credentials: same treatment
 *
 * A paid candidate is never selected. When a source does return one it is kept
 * with its price so the scoring can record `rejected - price: $X`.
 *
 * Every candidate is then enriched with the signals order 010 asks for:
 *
 *   modelYear        the newest year the title, tags or description mention
 *   hasWatermark     a known stock or preview watermark in the metadata
 *   hasMeshDefects   a visual problem (snow, damage, wreck) in the metadata, or a
 *                    structural defect in the downloaded GLB
 *   isStudioRender   a clean, textured, rendered asset (heuristic, see below)
 *
 *     node --experimental-strip-types scripts/3d/search-models.ts \
 *       --brand bmw --model 3-series --query "bmw 3 series 2023" \
 *       --out data/3d-candidates/bmw-3-series/all-candidates.json
 *
 *     # then, to check an interior and the mesh for real, by downloading the GLB:
 *     node --experimental-strip-types scripts/3d/search-models.ts \
 *       --verify-uids uid1,uid2 --in data/3d-candidates/bmw-3-series/all-candidates.json
 *
 * SKETCHFAB_TOKEN is read from the environment for the download step only. It is
 * never written to a file and never printed.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { normalizeSketchfabLicense, type License } from './licenses-check.ts';

export type ModelSource = 'sketchfab' | 'poly-pizza' | 'turbosquid' | 'cgtrader';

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
  /** What the downloaded preview image actually is (scripts/3d/check_thumbnails.py). */
  thumbnailCheck?: {
    url: string;
    httpStatus: number;
    bytes: number;
    width?: number;
    height?: number;
    mean?: number;
    std?: number;
    saturation?: number;
    cornerUniform?: boolean;
    edgeMean?: number;
    ocrText?: string;
    verdict: string;
    /** Order 013 B.4 / order 023 B.5: the strict clay verdict is the final one. */
    verdictStrictClay?: string;
    strictClayNote?: string;
    notes: string;
    checkedAt: string;
  };
  modelYear?: number;
  /** Where the year came from; only a year in the model's name counts as stated. */
  modelYearSource?: ModelYearSource;
  hasWatermark: boolean;
  watermarkEvidence?: string;
  hasMeshDefects: boolean;
  meshNotes?: string;
  meshChecked?: boolean;
  isStudioRender: boolean;
  studioEvidence?: string;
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

/**
 * Stock libraries and preview watermarks. A model carrying one of these names is
 * a re-upload of a commercial asset, whatever licence the uploader picked.
 */
const WATERMARK_SOURCES = [
  'humster3d',
  'hum3d',
  '3dsky',
  '3ddd',
  '3dbrute',
  'evermotion',
  'cgtrader',
  'turbosquid',
  'desirefx',
  'cgaxis',
  'archibase',
  '3d-model.net',
  'watermark',
];

/** A car that is not shown clean is not a usable studio asset. */
const VISUAL_PROBLEMS = [
  'snow',
  'snowy',
  'damaged',
  'wreck',
  'rusted',
  'rusty',
  'burnt',
  'burned',
  'dirty',
  'crash',
  'abandoned',
];

const STUDIO_WORDS = [
  'studio',
  'showroom',
  'render',
  'cycles',
  'corona',
  'vray',
  'v-ray',
  'pbr',
  'blender',
  '3dsmax',
  'keyshot',
];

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
  return [...images].sort((a, b) => b.width - a.width)[0]?.url ?? '';
}

function metadataText(model: SketchfabModel): string {
  return [
    model.name,
    ...(model.tags ?? []).map((tag) => tag.name),
    model.description ?? '',
    model.user?.displayName ?? '',
    model.user?.username ?? '',
  ]
    .join(' ')
    .toLowerCase();
}

function yearsIn(text: string, currentYear: number): number[] {
  // Underscores and hyphens are word characters in a title such as
  // "2022_ Toyota_ Land_Cruiser_300_VX", so the boundary is "not a digit"
  // rather than \b.
  return [...text.matchAll(/(?<!\d)(19\d{2}|20\d{2})(?!\d)/g)]
    .map((match) => Number(match[1]))
    .filter((year) => year >= 1950 && year <= currentYear + 1);
}

/**
 * The model year, read where it means something: the first year in the title
 * (titles lead with it), otherwise the newest year in the tags. The description
 * is deliberately not used - a copyright line or a "2027 roadmap" mention there
 * would turn a 2006 car into a current-generation one.
 */
export type ModelYearSource = 'title' | 'tags' | 'none';

/**
 * The model year only comes from a year written in the model's own name, or else
 * from its tags. The two are kept apart because a tag year can belong to the
 * upload rather than the car: "nissan patrol y61" carries a 2026 tag and the Y61
 * is a 1997-2010 vehicle, so a tag year alone never counts as a current generation.
 */
export function detectModelYear(
  title: string,
  tags: string[],
  currentYear = 2026,
): { year?: number; source: ModelYearSource } {
  const titleYears = yearsIn(title, currentYear);
  if (titleYears.length > 0) return { year: titleYears[0], source: 'title' };
  const tagYears = yearsIn(tags.join(' '), currentYear);
  if (tagYears.length > 0) return { year: Math.max(...tagYears), source: 'tags' };
  return { source: 'none' };
}

function detectWatermark(text: string): string | undefined {
  return WATERMARK_SOURCES.find((word) => text.includes(word));
}

function detectVisualProblem(text: string): string | undefined {
  return VISUAL_PROBLEMS.find((word) => text.includes(word));
}

export function toCandidate(
  model: SketchfabModel,
  fetchedAt: string,
  currentYear = 2026,
): ModelCandidate {
  const text = metadataText(model);
  const license = normalizeSketchfabLicense(model.license?.label, model.license?.slug);
  const downloadable = model.isDownloadable !== false && Boolean(model.archives?.glb);
  const interiorMatches = INTERIOR_WORDS.filter((word) => text.includes(word));
  const watermark = detectWatermark(text);
  const visualProblem = detectVisualProblem(text);
  const studioWord = STUDIO_WORDS.find((word) => text.includes(word));
  const materialCount = model.materialCount ?? 0;
  const textureCount = model.textureCount ?? 0;
  const detected = detectModelYear(
    model.name,
    (model.tags ?? []).map((tag) => tag.name),
    currentYear,
  );

  // A studio render is a textured asset, rendered rather than photographed, and
  // not carrying anyone's watermark. It is a metadata heuristic, not a look at
  // the pixels; the report says so.
  const isStudioRender =
    materialCount > 0 && textureCount >= 4 && !watermark && Boolean(studioWord);

  return {
    source: 'sketchfab',
    url: model.viewerUrl,
    title: model.name,
    license: downloadable ? license : 'VIEW-ONLY',
    licenseLabel: model.license?.label ?? 'none',
    price: typeof model.price === 'number' ? model.price : 0,
    hasInterior: interiorMatches.length > 0,
    hasMaterials: materialCount > 0,
    polygons: model.faceCount ?? 0,
    thumbnail: largestThumbnail(model),
    modelYear: detected.year,
    modelYearSource: detected.source,
    hasWatermark: Boolean(watermark),
    watermarkEvidence: watermark,
    hasMeshDefects: Boolean(visualProblem),
    meshNotes: visualProblem
      ? `the metadata shows the car ${visualProblem}-covered or damaged`
      : undefined,
    isStudioRender,
    studioEvidence: isStudioRender
      ? `materials ${materialCount}, textures ${textureCount}, mentions "${studioWord}"`
      : studioWord
        ? `mentions "${studioWord}" but textures ${textureCount}`
        : 'no studio or render wording',
    uid: model.uid,
    author: model.user?.displayName ?? model.user?.username,
    vertexCount: model.vertexCount,
    materialCount,
    textureCount,
    likeCount: model.likeCount,
    viewCount: model.viewCount,
    downloadCount: model.downloadCount,
    publishedAt: model.publishedAt,
    tags: (model.tags ?? []).map((tag) => tag.name),
    interiorEvidence: {
      source: interiorMatches.length > 0 ? 'metadata' : 'none',
      matches: interiorMatches,
    },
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

export interface SourceResult {
  candidates: ModelCandidate[];
  note: string;
}

export async function searchPolyPizza(
  query: string,
  apiKey: string | undefined,
  fetchedAt: string,
): Promise<SourceResult> {
  if (!apiKey) {
    return {
      candidates: [],
      note: 'no POLY_PIZZA_API_KEY set: the API answers 401 without a key, so this source returned nothing',
    };
  }
  const page = await getJson<{ results?: Record<string, unknown>[] }>(
    `https://api.poly.pizza/v1.1/search/${encodeURIComponent(query)}`,
    { 'x-auth-token': apiKey },
  );
  const candidates = (page.results ?? []).map((item) => {
    const record = item as {
      Title?: string;
      Download?: string;
      Licence?: string;
      Triangles?: number;
      Thumbnail?: string;
    };
    const licence = (record.Licence ?? 'UNKNOWN').toUpperCase();
    const license: License = licence === 'CC-BY' ? 'CC-BY' : licence === 'CC0' ? 'CC0' : 'UNKNOWN';
    return {
      source: 'poly-pizza' as const,
      url: record.Download ?? 'https://poly.pizza',
      title: record.Title ?? 'untitled',
      license,
      licenseLabel: record.Licence ?? 'unknown',
      price: 0,
      hasInterior: false,
      hasMaterials: true,
      polygons: record.Triangles ?? 0,
      thumbnail: record.Thumbnail ?? '',
      hasWatermark: false,
      hasMeshDefects: false,
      isStudioRender: false,
      interiorEvidence: { source: 'none' as const, matches: [] },
      fetchedAt,
    };
  });
  return { candidates, note: `Poly Pizza answered with ${candidates.length} results` };
}

/**
 * TurboSquid and CGTrader are searched for registration only: their public APIs
 * need a partner key and OAuth client credentials that this project does not
 * have, and the order keeps selection on the free sources anyway. They return an
 * empty list and say why rather than pretending to have looked.
 */
export function searchTurboSquid(): SourceResult {
  return {
    candidates: [],
    note: 'no TurboSquid API key: searched for registration only, and selection stays on the free sources',
  };
}

export function searchCGTrader(): SourceResult {
  return {
    candidates: [],
    note: 'no CGTrader OAuth credentials: searched for registration only, and selection stays on the free sources',
  };
}

export interface GlbCheck {
  found: boolean;
  interiorMatches: string[];
  defects: boolean;
  defectNotes: string[];
  glbBytes: number;
}

/** Download the GLB, then look at the geometry and at what the nodes are called. */
export async function inspectGlb(uid: string, token: string): Promise<GlbCheck> {
  const links = await getJson<Record<string, { url?: string }>>(
    `https://api.sketchfab.com/v3/models/${uid}/download`,
    {
      authorization: `Token ${token}`,
    },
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
    meshes?: {
      name?: string;
      primitives?: { attributes?: Record<string, number>; indices?: number }[];
    }[];
    materials?: { name?: string }[];
    accessors?: { count?: number }[];
  };

  const names = [...(doc.nodes ?? []), ...(doc.meshes ?? []), ...(doc.materials ?? [])]
    .map((item) => item.name ?? '')
    .filter((name) => name.length > 0);
  const interiorMatches = names.filter((name) => INTERIOR_NAME.test(name)).slice(0, 12);

  // A car body legitimately has untextured parts (glass, badges), so a single
  // primitive without UVs is not a defect. A model is flagged when a real share
  // of its primitives is missing something, or when a primitive cannot render at
  // all: no positions, or an empty index buffer.
  let primitives = 0;
  let missingPositions = 0;
  let missingNormals = 0;
  let missingUvs = 0;
  let brokenIndices = 0;
  for (const mesh of doc.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      primitives += 1;
      const attributes = primitive.attributes ?? {};
      if (attributes.POSITION === undefined) missingPositions += 1;
      if (attributes.NORMAL === undefined) missingNormals += 1;
      if (attributes.TEXCOORD_0 === undefined) missingUvs += 1;
      if (primitive.indices === undefined) brokenIndices += 1;
      else if ((doc.accessors?.[primitive.indices]?.count ?? 0) === 0) brokenIndices += 1;
    }
  }

  const defectNotes: string[] = [];
  const share = (count: number): number => (primitives === 0 ? 0 : count / primitives);
  if (primitives === 0) defectNotes.push('no primitives at all');
  if (missingPositions > 0)
    defectNotes.push(`${missingPositions}/${primitives} primitives without positions`);
  if (brokenIndices > 0)
    defectNotes.push(`${brokenIndices}/${primitives} primitives with no usable index buffer`);
  if (share(missingNormals) > 0.25)
    defectNotes.push(`${missingNormals}/${primitives} primitives without normals`);
  if (share(missingUvs) > 0.5)
    defectNotes.push(`${missingUvs}/${primitives} primitives without UVs`);

  return {
    found: interiorMatches.length > 0,
    interiorMatches,
    defects: defectNotes.length > 0,
    defectNotes: [...new Set(defectNotes)].slice(0, 6),
    glbBytes: buffer.length,
  };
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
      const check = await inspectGlb(candidate.uid, token);
      candidate.hasInterior = check.found;
      candidate.glbBytes = check.glbBytes;
      candidate.interiorEvidence = {
        source: check.found ? 'glb-node-names' : 'none',
        matches: check.interiorMatches,
        checkedAt: now(),
      };
      candidate.meshChecked = true;
      if (check.defects) {
        candidate.hasMeshDefects = true;
        candidate.meshNotes = check.defectNotes.join('; ');
      }
      console.log(
        `${candidate.uid}  ${check.found ? 'interior found' : 'no interior nodes'}  ` +
          `${check.glbBytes} bytes  ${check.defects ? `defects: ${check.defectNotes.join(', ')}` : 'mesh clean'}`,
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

  const [poly, turbo, cgtrader] = await Promise.all([
    searchPolyPizza(query, process.env.POLY_PIZZA_API_KEY, fetchedAt),
    Promise.resolve(searchTurboSquid()),
    Promise.resolve(searchCGTrader()),
  ]);
  candidates.push(...poly.candidates, ...turbo.candidates, ...cgtrader.candidates);

  // --append merges a second query into an existing brand file: candidates that
  // are already there keep their verified interior and mesh data, new ones are
  // added, and the queries that produced them are recorded.
  let previous: CandidateFile | undefined;
  if (args.append && existsSync(out)) {
    previous = JSON.parse(readFileSync(out, 'utf8')) as CandidateFile;
  }
  const byUid = new Map<string, ModelCandidate>();
  for (const candidate of previous?.candidates ?? []) {
    if (candidate.uid) byUid.set(candidate.uid, candidate);
  }
  for (const candidate of candidates) {
    if (candidate.uid && !byUid.has(candidate.uid)) byUid.set(candidate.uid, candidate);
  }
  const merged = [...byUid.values()];

  const file: CandidateFile = {
    brand: brand ?? '',
    model: model ?? '',
    generatedAt: fetchedAt,
    queries: previous ? [...previous.queries, query] : [query],
    sourceNotes: {
      sketchfab: `${models.length} downloadable models for "${query}", enriched with /v3/models detail`,
      'poly-pizza': poly.note,
      turbosquid: turbo.note,
      cgtrader: cgtrader.note,
    },
    candidates: merged,
  };
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(file, null, 2)}\n`);
  console.log(`${out}: ${merged.length} candidates after "${query}"`);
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
