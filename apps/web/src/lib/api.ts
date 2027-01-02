import { apiBase } from './api-base';
import { apiRequestPolicy, trustedSourceHeaders } from './api-trusted-source';
import { quotaTokenHeaders } from './api-quota-token';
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
  bodySubtype?: string | null;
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
  electrification?: string | null;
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
  /* The compare board's dimensions, from the list answer; null when unstated. */
  lengthMm?: number | null;
  widthMm?: number | null;
  widthBodyMm?: number | null;
  widthWithMirrorsMm?: number | null;
  widthMirrorsState?: string | null;
  heightMm?: number | null;
  wheelbaseMm?: number | null;
  /** The primary licensed image's storage key, or null when the car has none. */
  imageKey?: string | null;
  imageAlt?: string | null;
  /** True when the picture is an illustration made for this project, not a photograph. */
  imageIllustrative?: boolean;
}
export interface VehicleDetail extends VehicleSummary {
  engine: Record<string, number | string | null>;
  /* The detail answer's own objects: the summary carries only the type/name
     pair, so gears and the transmission's stated name live here. */
  transmission?: {
    code: string | null;
    type: string | null;
    transmissionCode?: string | null;
    gears: number | null;
    name: string | null;
  } | null;
  drivetrain?: { code: string | null; drivetrainCode?: string | null; name: string | null };
  specifications?: Record<string, unknown>;
  fieldSources?: {
    fieldCode: string;
    resolutionStatus: string;
    sourceUrl: string | null;
    retrievedAt: string | null;
    evidenceText?: string | null;
    measurementDefinition?: string | null;
    rawValueText?: string | null;
    rawUnit?: string | null;
    /* 0067: the specific official check behind a documented
       not_published_by_source resolution; retrievedAt is the check date. */
    officialCheckKind?: string | null;
    officialCheckScope?: string | null;
  }[];
  dimensions: Record<string, number | null> | null;
  sources: { name: string; url: string | null; retrievedAt: string | null }[];
  /* Published, displayed, licence-approved gallery rows for this trim.
     storageKey is the file key carPhoto resolves under the same display
     gate as the primary image; a row whose file is not on disk resolves to
     no picture rather than another car's. */
  media: {
    id: string;
    viewType: string;
    angle: string | null;
    colorName: string | null;
    altText: string | null;
    storageKey?: string | null;
    isPrimary: boolean;
  }[];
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
      headers: { ...quotaTokenHeaders(path), ...(await trustedSourceHeaders(url)) },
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
  /** Drivetrain name, exact, repeatable. */
  drivetrainAny?: string[];
  /** Minimum seats; a row stating no seats does not match. */
  minSeats?: number;
  /** Exact doors; a row stating no doors does not match. */
  doors?: number;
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
/* The walk stops here even when the catalogue is larger: callers that
   print the list must compare `items.length` with `total` and say so,
   instead of presenting the first thousand as the whole catalogue. */
export const LIST_ALL_VEHICLES_CAP = 1000;

export async function listAllVehicles(): Promise<VehicleListResult> {
  const first = await listVehicles({ take: 100, skip: 0 });
  const items = [...first.items];
  let total = first.total;
  while (items.length < total && items.length < LIST_ALL_VEHICLES_CAP) {
    const next = await listVehicles({ take: 100, skip: items.length });
    if (!next.items.length) break;
    items.push(...next.items);
    total = next.total;
  }
  return { items, total };
}

/**
 * A non-2xx answer, or an answer that arrived and then failed to parse. The status is the
 * one the API actually sent, kept so a page can report it without guessing at it.
 */
export class ApiStatusError extends Error {
  constructor(
    path: string,
    readonly status: number,
  ) {
    super(`API ${path} ${status}`);
    this.name = 'ApiStatusError';
  }
}

/** One answer: the body the caller wanted, and the status the API sent with it. */
export interface ApiAnswer<T> {
  body: T;
  status: number;
}

/**
 * Read one answer. The status is taken before anything is parsed, so a body that does not
 * parse still reports the status the API sent rather than losing it to the parse error.
 */
async function readAnswer<T>(path: string, r: Response): Promise<ApiAnswer<T>> {
  if (!r.ok) throw new ApiStatusError(path, r.status);
  try {
    return { body: (await r.json()) as T, status: r.status };
  } catch {
    throw new ApiStatusError(path, r.status);
  }
}

export async function listVehiclesAnswer(
  filters: VehicleFilters = {},
): Promise<ApiAnswer<VehicleListResult>> {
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
  const r = await apiGet(`/vehicles${qs ? `?${qs}` : ''}`, 60);
  return readAnswer<VehicleListResult>('/vehicles', r);
}

export async function listVehicles(filters: VehicleFilters = {}): Promise<VehicleListResult> {
  return (await listVehiclesAnswer(filters)).body;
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
  drivetrains: string[];
  seats: number[];
  doors: number[];
  /** The catalogue category tabs at least one row matches. */
  categories: string[];
  /** The strongest stated power in hp, or null when no row states one. */
  maxPower: number | null;
}

export async function listCatalogueFacetsAnswer(): Promise<ApiAnswer<CatalogueFacetsResponse>> {
  const r = await apiGet('/catalogue/facets', 60);
  return readAnswer<CatalogueFacetsResponse>('/catalogue/facets', r);
}

export async function listCatalogueFacets(): Promise<CatalogueFacetsResponse> {
  return (await listCatalogueFacetsAnswer()).body;
}

export async function getVehicle(id: string): Promise<VehicleDetail | null> {
  const r = await apiGet(`/vehicles/${encodeURIComponent(id)}`, 60);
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
  const r = await apiGet(`/studio/models/${encodeURIComponent(modelId)}/camera-presets`, 30);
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

/* Parts publication is a gate, not catalogue copy: these reads are
   uncached so a newly published part appears and an unpublished one
   disappears on the next request, never up to a minute later. */
export async function listParts(
  filters: { brand?: string; category?: string; take?: number; skip?: number } = {},
): Promise<PartListResult> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  const r = await apiGet(`/parts${qs ? `?${qs}` : ''}`, 0);
  if (!r.ok) throw new Error(`API /parts ${r.status}`);
  return r.json();
}

export async function getPart(slug: string): Promise<PartDetail | null> {
  const r = await apiGet(`/parts/${encodeURIComponent(slug)}`, 0);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`API /parts/${slug} ${r.status}`);
  return r.json();
}

export async function listPartBrands(): Promise<PartFilterOption[]> {
  const r = await apiGet('/part-brands', 0);
  if (!r.ok) throw new Error(`API /part-brands ${r.status}`);
  return r.json();
}

export async function listPartCategories(): Promise<PartCategoryOption[]> {
  const r = await apiGet('/part-categories', 0);
  if (!r.ok) throw new Error(`API /part-categories ${r.status}`);
  return r.json();
}

/* ---------------------------------------------------------------------------
 * Parts marketplace (dealer offers). Buyer reads only: published, unexpired
 * offers from approved dealers, ranked exact number > trust > completeness >
 * proximity > freshness > price by the API. Writing goes through the web
 * proxy at /api/part-offers so the session cookie never reaches JavaScript.
 * ------------------------------------------------------------------------- */

export interface GuidedFieldOption {
  key: string;
  labelAr: string;
  labelEn: string;
  suggestions: string[];
  mounting?: boolean;
}
export interface PartTypeOption {
  code: string;
  nameAr: string;
  nameEn: string;
  synonyms: string[];
  guidedFields: GuidedFieldOption[];
}
export interface PartOfferSummary {
  id: string;
  condition: 'new' | 'used';
  quantity: number;
  price_amount: string;
  currency_code: string;
  city: string;
  pickup_available: boolean;
  delivery_available: boolean;
  warranty: string | null;
  completeness: number;
  expires_at: string;
  part_type_code: string;
  market_name: string;
  manufacturer: string;
  part_model: string | null;
  manufacturer_number: string | null;
  oem_number: string | null;
  no_visible_number: boolean;
  dealer_slug: string | null;
  dealer_name: string;
  exact_number_match: boolean;
  trustLevel: 'oem' | 'reviewed' | 'dealer_claim' | 'none';
  unreviewed_fitment_count?: string;
  photo_count: string;
}
export interface PartOfferSearchResult {
  items: PartOfferSummary[];
  total: number;
  take: number;
  skip: number;
}

export async function listPartTypes(): Promise<PartTypeOption[]> {
  const r = await apiGet('/part-offers/types', 300);
  if (!r.ok) throw new Error(`API /part-offers/types ${r.status}`);
  return r.json();
}

/* Offer state changes when an offer is sold, suspended or expires; a
   cached search/detail/dealer read would keep it on the market. */
export async function searchPartOffers(
  filters: Record<string, string | number | undefined> = {},
): Promise<PartOfferSearchResult> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  const r = await apiGet(`/part-offers/search${qs ? `?${qs}` : ''}`, 0);
  if (!r.ok) throw new Error(`API /part-offers/search ${r.status}`);
  return r.json();
}

export interface PartOfferDetail {
  offer: Record<string, unknown>;
  fitments: Record<string, unknown>[];
  unreviewedFitmentCount?: number;
  photos: { kind: string; url: string; sort_order: number }[];
  otherOffersForSamePart: Record<string, unknown>[];
}

export async function getPartOffer(id: string): Promise<PartOfferDetail | null> {
  const r = await apiGet(`/part-offers/${encodeURIComponent(id)}`, 0);
  /* A malformed id is 400 from the UUID pipe: that offer cannot exist,
     so it is a 404 page, not an unavailable-with-retry dead end. */
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error(`API /part-offers/${id} ${r.status}`);
  return r.json();
}

export interface PartDealerPage {
  dealer: Record<string, unknown>;
  offers: Record<string, unknown>[];
  offerCount: number;
}

export async function getPartDealer(slug: string): Promise<PartDealerPage | null> {
  const r = await apiGet(`/part-dealers/${encodeURIComponent(slug)}`, 0);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`API /part-dealers/${slug} ${r.status}`);
  return r.json();
}
