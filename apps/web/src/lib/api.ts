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
  /** The market the specification is published for, e.g. "US" or "EU". */
  market: string;
  contentLevel: number;
  verificationStatus: string;
  /* The figures the catalogue card prints. Nullable all the way down: the record
     either carries the figure or it does not, and the card draws nothing in its
     place rather than a zero. */
  displacementCc?: number | null;
  fuelType?: string | null;
  cylinders?: number | null;
  powerHp?: number | null;
  powerKw?: number | null;
  torqueNm?: number | null;
  transmissionType?: string | null;
  transmissionGears?: number | null;
  drivetrainName?: string | null;
  priceAmount?: number | null;
  priceCurrency?: string | null;
  priceType?: string | null;
  acceleration0To100?: number | null;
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
const base = () => process.env.API_URL ?? 'http://localhost:4000';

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
    return await fetch(`${base()}${path}`, {
      next: { revalidate },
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
  /** Two-letter market code, e.g. "US" or "EU". */
  market?: string;
  /** Price band. Amounts are per market in their own currency, so the API reports the band as ignored. */
  price?: string;
  /** Currency the amount band is expressed in, so the band compares like with like. */
  currency?: string;
  priceMin?: number;
  priceMax?: number;
  /** Page order: "make" (catalogue order) or one of the figure orders. */
  sort?: string;
  /** Page size, 1-100. */
  take?: number;
  skip?: number;
}
export interface VehicleListResult {
  items: VehicleSummary[];
  total: number;
  /** True when a price band was asked for and could not be applied. */
  priceFilterIgnored?: boolean;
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
  return { items, total, priceFilterIgnored: first.priceFilterIgnored };
}

export async function listVehicles(filters: VehicleFilters = {}): Promise<VehicleListResult> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    /* An unset filter is left out; a zero is a value the visitor asked for
       (priceMin=0, skip=0) and is sent. */
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  const r = await apiGet(`/vehicles${qs ? `?${qs}` : ''}`, 60);
  if (!r.ok) throw new Error(`API /vehicles ${r.status}`);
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
