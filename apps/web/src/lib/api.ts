export interface StartingPrice {
  currency: string;
  amountMin: number | null;
  amountMax: number | null;
  priceKind: string;
  /** True only when the source calls the figure a starting price, which is when a card may
   *  say "from". A distributor's figure never stands in for the brand's own. */
  isStarting: boolean;
}

export interface VehicleSummary {
  id: string;
  make: string;
  makeSlug: string;
  /** The brand name the manufacturer's Arabic page prints, null where it prints none. */
  makeNameAr: string | null;
  model: string;
  modelSlug: string;
  /** The model name that page prints, null where it prints none. */
  modelNameAr: string | null;
  /** null when the manufacturer's page prints no model year for this row. */
  year: number | null;
  variant: string;
  bodyStyle: string | null;
  powertrainState: string;
  storedContentLevel: number;
  contentLevel: number;
  verificationStatus: string;
  specsKnown: number;
  specsTotal: number;
  startingPrice?: StartingPrice;
}

/** One option a filter offers, with the number of rows behind it. */
export interface FacetCount {
  value: string;
  count: number;
}
export interface YearFacetCount {
  value: number;
  count: number;
}
/** What each filter dimension holds, counted under every other filter in force. The two
 *  "missing" numbers are the rows that publish no value for that dimension and therefore
 *  cannot match a filter on it. */
export interface VehicleFacets {
  bodyStyle: FacetCount[];
  bodyStyleMissing: number;
  year: YearFacetCount[];
  yearMissing: number;
}

export interface VehicleList {
  items: VehicleSummary[];
  total: number;
  take: number;
  skip: number;
  facets: VehicleFacets;
}

export interface BrandSummary {
  slug: string;
  name: string;
}
export interface VehicleDetail extends VehicleSummary {
  market: string;
  engine: Record<string, number | string | null>;
  dimensions: Record<string, number | null> | null;
  sources: { name: string; url: string | null; retrievedAt: string | null }[];
  media: unknown[];
}
import { buildVehicleSearchParams, type VehicleQuery } from './vehicle-query';

const base = () => process.env.API_URL ?? 'http://localhost:4000';

/** A call the API answered with a status other than 200, carrying that status. The page reads
 *  it: a 429 is a busy API with its own honest message, not the generic "could not be loaded". */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(`API ${path} ${status}`);
    this.name = 'ApiError';
  }
}

/** True when the API answered 429, so the page can say it is busy instead of broken. */
export function isRateLimited(e: unknown): e is ApiError {
  return e instanceof ApiError && e.status === 429;
}

/** The Retry-After the API sent, in seconds, when it sent a usable one. */
function retryAfter(r: Response): number | null {
  const raw = r.headers.get('retry-after');
  if (raw === null) return null;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

function failed(r: Response, path: string): ApiError {
  return new ApiError(r.status, path, retryAfter(r));
}

/** The catalogue, filtered in SQL. Every filter and the page boundary go to the API; nothing
 *  here trims a list the browser already holds. */
export async function listVehicles(query: VehicleQuery = {}): Promise<VehicleList> {
  const search = buildVehicleSearchParams(query);
  const r = await fetch(`${base()}/vehicles?${search}`, { cache: 'no-store' });
  if (!r.ok) throw failed(r, '/vehicles');
  return r.json();
}

/** The counts behind the filters, without the rows. take 0 tells the API to skip the items
 *  query, so the page can paint its heading and its filters from the facets and stream the
 *  list behind them. */
export async function listVehicleFacets(query: VehicleQuery = {}): Promise<VehicleFacets> {
  const params = new URLSearchParams(buildVehicleSearchParams(query));
  params.set('take', '0');
  params.delete('skip');
  const r = await fetch(`${base()}/vehicles?${params.toString()}`, { cache: 'no-store' });
  if (!r.ok) throw failed(r, '/vehicles');
  const body = (await r.json()) as VehicleList;
  return body.facets;
}

export async function listBrands(): Promise<BrandSummary[]> {
  const r = await fetch(`${base()}/vehicles/brands`, { next: { revalidate: 60 } });
  if (!r.ok) throw failed(r, '/vehicles/brands');
  const body = (await r.json()) as { brands: BrandSummary[] };
  return body.brands;
}
export async function getVehicle(id: string): Promise<VehicleDetail | null> {
  const r = await fetch(`${base()}/vehicles/${id}`, { next: { revalidate: 60 } });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw failed(r, `/vehicles/${id}`);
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
  const r = await fetch(`${base()}/studio/models/${modelId}/camera-presets`, {
    next: { revalidate: 30 },
  });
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
