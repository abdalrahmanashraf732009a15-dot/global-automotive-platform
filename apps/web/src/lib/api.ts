import { apiBase } from './api-base';
import type { DiagEvent, DiagSink } from './diag-types';
import { apiRequestPolicy, trustedSourceHeaders } from './api-trusted-source';
export interface VehicleSummary {
  id: string;
  make: string;
  /** The brand's URL slug, as the API publishes it (e.g. "honda"). */
  makeSlug: string;
  model: string;
  /** The model's URL slug, as the API publishes it (e.g. "honda-civic-type-r"). */
  modelSlug: string;
  /** The model year the record publishes. Null when the record states none. */
  year: number | null;
  /** The trim name the record publishes. Null when the record names none. */
  trim: string | null;
  bodyStyle: string | null;
  /** The model classification the record states (sedan, suv, luxury...), or null. */
  segment?: string | null;
  contentLevel: number;
  verificationStatus: string;
  /* The figures the catalogue card prints. Nullable all the way down: the record
     either carries the figure or it does not, and the card draws nothing in its
     place rather than a zero. */
  displacementCc?: number | null;
  /** The engine name the record states, or null when it names none. */
  engineName?: string | null;
  fuelType?: string | null;
  cylinders?: number | null;
  powerHp?: number | null;
  powerKw?: number | null;
  torqueNm?: number | null;
  transmissionType?: string | null;
  transmissionGears?: number | null;
  drivetrainName?: string | null;
  acceleration0To100?: number | null;
  /** Seats, doors and top speed as the record states them; null when it states none. */
  seats?: number | null;
  doors?: number | null;
  topSpeedKmh?: number | null;
  /** The primary licensed image's storage key, or null when the car has none. */
  imageKey?: string | null;
  imageAlt?: string | null;
  /** True when the picture is an illustration made for this project, not a photograph. */
  imageIllustrative?: boolean;
}
export interface VehicleDetail extends VehicleSummary {
  engine: Record<string, number | string | null>;
  dimensions: Record<string, number | null> | null;
  sources: { name: string; url: string | null; retrievedAt: string | null }[];
  media: unknown[];
}
const base = apiBase;

/** How long one server-side request to the API may take before it is abandoned.
 *  A request that never answers would otherwise hold the page open until the
 *  platform kills it, which is what turned a slow API into a page with no cars
 *  and no explanation. */
export const API_TIMEOUT_MS = 5000;

/** The API did not answer within the timeout. A page that catches this can say
 *  the catalogue did not answer in time, which is a different fact from the
 *  catalogue being empty, and a different fact from the API refusing. */
export class ApiTimeoutError extends Error {
  readonly path: string;
  constructor(path: string) {
    super(`API ${path} did not answer within ${API_TIMEOUT_MS} ms`);
    this.name = 'ApiTimeoutError';
    this.path = path;
  }
}

/** `AbortSignal.timeout` rejects with a DOMException named TimeoutError; a fetch
 *  layer can surface the same abort as AbortError, and some wrap it in a cause. */
function isTimeout(error: unknown): boolean {
  if (error instanceof ApiTimeoutError) return true;
  if (!(error instanceof Error)) return false;
  if (error.name === 'TimeoutError' || error.name === 'AbortError') return true;
  const cause = (error as { cause?: unknown }).cause;
  return cause instanceof Error && (cause.name === 'TimeoutError' || cause.name === 'AbortError');
}

/** One GET against the API, bounded by API_TIMEOUT_MS. The caller decides what a
 *  status code means; this only guarantees the request cannot hang. */
async function apiGet(path: string, revalidate: number): Promise<Response> {
  try {
    const url = `${base()}${path}`;
    return await fetch(url, {
      next: { revalidate },
      headers: await trustedSourceHeaders(url),
      ...apiRequestPolicy(process.env),
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
  } catch (error) {
    if (isTimeout(error)) throw new ApiTimeoutError(path);
    throw error;
  }
}

export interface VehicleFilters {
  make?: string;
  /** Free text over make, model and trim; the API runs it through the catalogue search. */
  q?: string;
  /** Model slug, e.g. "honda-civic-type-r". */
  model?: string;
  /** Body style, lowercase: "coupe", "suv", "hatchback". */
  body?: string;
  /** Fuel type as the record states it, matched case-insensitively. */
  fuel?: string;
  /** Transmission type as the record states it, matched case-insensitively. */
  transmission?: string;
  /** Model year, exact. */
  year?: number;
  /** Page order: "make" (catalogue order) or one of the figure orders. */
  sort?: string;
  /** Page size, 1-100. */
  take?: number;
  skip?: number;
  /** Body style, partial match, repeatable. The catalogue page's own filter. */
  bodyLike?: string[];
  /** Fuel type, exact, repeatable. */
  fuelAny?: string[];
  /** Transmission type, exact, repeatable. */
  transmissionAny?: string[];
  yearFrom?: number;
  yearTo?: number;
  minPower?: number;
  category?: string;
  /** Append a unique column to the catalogue order. The catalogue page always
   *  sends it; nothing else does. */
  stableOrder?: boolean;
}
export interface VehicleListResult {
  items: VehicleSummary[];
  total: number;
}
/** Every vehicle the API lists, paged at the endpoint's own limit of 100. The
 *  catalogue page prints all of them, so it asks for all of them instead of
 *  silently showing the first page. */
export async function listAllVehicles(): Promise<VehicleListResult> {
  const first = await listVehicles({ take: 100, skip: 0 });
  const items = [...first.items];
  let total = first.total;
  while (items.length < total && items.length < 1000) {
    const next = await listVehicles({ take: 100, skip: items.length });
    if (!next.items.length) break;
    items.push(...next.items);
    total = next.total;
  }
  return { items, total };
}

export async function listVehicles(
  filters: VehicleFilters = {},
  diagSink?: DiagSink,
): Promise<VehicleListResult> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    /* An unset filter is left out; a zero is a value the visitor asked for
       (priceMin=0, skip=0) and is sent. */
    if (value === undefined || value === null || value === '' || value === false) continue;
    /* A list becomes a repeated key, which is the only form the API reads for a
       multi-value filter. A single value keeps the shape it always had. */
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item === undefined || item === null || item === '') continue;
        params.append(key, String(item));
      }
      continue;
    }
    params.set(key, String(value));
  }
  const qs = params.toString();
  /* DIAGNOSTIC (temporary, removed before acceptance): the caller may hand in a
     sink, and the Search page only does so for one navigation a test names. The
     sink receives metadata; it never receives a URL, a header or a body, and the
     request below is byte-for-byte the one this function always sent. */
  const started = Date.now();
  /* The write is awaited, and bounded. The bound means the wait can end before the
     line is on disk, so an absent line is missing evidence, never proof that the
     request was not observed; the file that exists, and the inventory at the end of
     the job, are what the reading rests on. A slow or broken diagnostic must not
     hold the page or change what the request does, and a sink that throws is
     swallowed. */
  const report = async (event: Omit<DiagEvent, 'ms' | 'filters'>): Promise<void> => {
    if (!diagSink) return;
    const wait = new Promise<void>((resolve) => {
      setTimeout(resolve, 250);
    });
    try {
      await Promise.race([
        diagSink({
          ...event,
          ms: Date.now() - started,
          filters: filters as Record<string, unknown>,
        }),
        wait,
      ]);
    } catch {
      /* A diagnostic that cannot write must not change what the page does. */
    }
  };
  let r: Response;
  try {
    r = await apiGet(`/vehicles${qs ? `?${qs}` : ''}`, 60);
  } catch (error) {
    const name = (error as { name?: string } | null)?.name;
    await report({
      outcome:
        error instanceof ApiTimeoutError
          ? 'timeout'
          : name === 'AbortError'
            ? 'abort'
            : 'transport',
      status: null,
      count: null,
    });
    throw error;
  }
  if (!r.ok) {
    await report({ outcome: 'http_error', status: r.status, count: null });
    throw new Error(`API /vehicles ${r.status}`);
  }
  let body: VehicleListResult;
  try {
    body = (await r.json()) as VehicleListResult;
  } catch (error) {
    /* A body that is not JSON is a different failure from a refused request, and
       it is recorded as such rather than as a count of zero. */
    await report({ outcome: 'unreadable', status: r.status, count: null });
    throw error;
  }
  await report({
    outcome: 'ok',
    status: r.status,
    count: typeof body.total === 'number' ? body.total : null,
  });
  return body;
}
/** The values the catalogue page's controls offer, as the API publishes them:
 *  every list holds the stored text, unfolded and unmerged. */
export interface CatalogueFacetsResponse {
  makes: { slug: string; name: string }[];
  models: { slug: string; name: string; makeSlug: string; makeName: string }[];
  years: number[];
  bodies: string[];
  fuels: string[];
  transmissions: string[];
}

export async function listCatalogueFacets(): Promise<CatalogueFacetsResponse> {
  const r = await apiGet('/catalogue/facets', 60);
  if (!r.ok) throw new Error(`API /catalogue/facets ${r.status}`);
  return r.json();
}

export async function getVehicle(id: string): Promise<VehicleDetail | null> {
  const r = await apiGet(`/vehicles/${id}`, 60);
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error(`API /vehicles/${id} ${r.status}`);
  return r.json();
}

export interface CameraPreset {
  id: string;
  code: string;
  kind: 'exterior' | 'interior';
  position: [number, number, number] | number[];
  target: number[];
  fov: number;
  sortOrder: number;
}
export interface CameraPresetList {
  modelId: string;
  kind: 'exterior' | 'interior' | null;
  items: CameraPreset[];
  interiorCount: number;
}

/** Standard 3: the named camera views stored for one 3D model, interior included. */
export async function listCameraPresets(modelId: string): Promise<CameraPresetList | null> {
  const r = await apiGet(`/studio/models/${modelId}/camera-presets`, 30);
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error(`API /studio/models/${modelId}/camera-presets ${r.status}`);
  return r.json();
}

export interface BuildComparisonRow {
  slotId: string;
  optionA: string | null;
  optionB: string | null;
  materialA: string | null;
  materialB: string | null;
  state: 'same' | 'changed' | 'only_in_a' | 'only_in_b';
  slotName: string | null;
  optionAName: string | null;
  optionBName: string | null;
}
export interface BuildComparison {
  buildA: string;
  buildB: string;
  rows: BuildComparisonRow[];
  changedCount: number;
}

/* ---------------------------------------------------------------------------
 * Parts (read-only). The API carries the publication gate; this layer only asks
 * and never decides what is visible. A part the API does not return is a part
 * this application does not know exists.
 * ------------------------------------------------------------------------- */

export interface PartSummary {
  id: string;
  sku: string;
  name: string;
  slug: string;
  brandName: string;
  brandSlug: string;
  categoryName: string;
  categoryCode: string;
  verificationStatus: string;
  sourceName: string | null;
  hasImage: boolean;
}

export interface PartDetail extends PartSummary {
  description: string | null;
}

export interface PartListResult {
  items: PartSummary[];
  total: number;
  take: number;
  skip: number;
}

export interface PartFilterOption {
  slug: string;
  name: string;
  parts: number;
}

export interface PartCategoryOption {
  code: string;
  name: string;
  parts: number;
}

export async function listParts(
  filters: { brand?: string; category?: string; take?: number; skip?: number } = {},
): Promise<PartListResult> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  const r = await apiGet(`/parts${qs ? `?${qs}` : ''}`, 60);
  if (!r.ok) throw new Error(`API /parts ${r.status}`);
  return r.json();
}

export async function getPart(slug: string): Promise<PartDetail | null> {
  const r = await apiGet(`/parts/${encodeURIComponent(slug)}`, 60);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`API /parts/${slug} ${r.status}`);
  return r.json();
}

export async function listPartBrands(): Promise<PartFilterOption[]> {
  const r = await apiGet('/part-brands', 60);
  if (!r.ok) throw new Error(`API /part-brands ${r.status}`);
  return r.json();
}

export async function listPartCategories(): Promise<PartCategoryOption[]> {
  const r = await apiGet('/part-categories', 60);
  if (!r.ok) throw new Error(`API /part-categories ${r.status}`);
  return r.json();
}
