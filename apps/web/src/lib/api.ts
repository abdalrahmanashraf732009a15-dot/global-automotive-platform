export interface VehicleSummary {
  id: string;
  make: string;
  makeSlug: string;
  model: string;
  modelSlug: string;
  /** Null when the record does not print a model year: a year is never invented. */
  year: number | null;
  trim: string | null;
  bodyStyle: string | null;
  contentLevel: number;
  verificationStatus: string;
  /** How many specifications the database holds for this configuration. */
  specCount: number;
  market: string;
  marketName: string;
  fuel: string | null;
}

export interface VehicleQuery {
  q?: string;
  make?: string;
  model?: string;
  market?: string;
  bodyStyle?: string;
  fuel?: string;
  transmission?: string;
  drivetrain?: string;
  year?: number;
  yearFrom?: number;
  yearTo?: number;
  sort?: 'alphabetical' | 'relevance';
  take?: number;
  skip?: number;
}

export interface VehicleFacets {
  markets: { code: string; name: string }[];
  brands: { slug: string; name: string }[];
  models: { makeSlug: string; slug: string; name: string }[];
  bodyStyles: string[];
  fuels: string[];
  transmissions: string[];
  drivetrains: string[];
  years: { from: number | null; to: number | null };
}
export interface VehicleSpecValue {
  code: string;
  name: string;
  unit: string | null;
  valueNumber: number | null;
  valueText: string | null;
}

export interface VehicleSpec extends VehicleSpecValue {
  category: string | null;
  /** "value" when the row states one, "unknown" when it states that none is recorded. */
  state: 'value' | 'unknown';
  verificationStatus: string;
  sourceName: string | null;
  sourceUrl: string | null;
  retrievedAt: string | null;
  updatedAt: string;
}

export interface VehicleTrimRow {
  id: string;
  trim: string | null;
  modelYear: number | null;
  market: string;
  specCount: number;
  current: boolean;
  specs: VehicleSpecValue[];
}

export interface VehicleDetail extends VehicleSummary {
  market: string;
  engine: Record<string, number | string | null>;
  dimensions: Record<string, number | null> | null;
  sources: { name: string; url: string | null; retrievedAt: string | null }[];
  media: unknown[];
  specs: VehicleSpec[];
  generations: {
    code: string | null;
    startYear: number | null;
    endYear: number | null;
    modelYear: number | null;
    market: string;
  }[];
  trims: VehicleTrimRow[];
  updatedAt: string | null;
}
const base = () => process.env.API_URL ?? 'http://localhost:4000';

/** The catalogue query. Every filter is sent only when it has a value, which is what keeps
 *  a car with no value in a field in the list until someone filters on that field. */
export async function listVehicles(
  query: VehicleQuery = {},
): Promise<{ items: VehicleSummary[]; total: number; take: number; skip: number; sort: string }> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  const r = await fetch(`${base()}/vehicles${qs ? `?${qs}` : ''}`, { next: { revalidate: 60 } });
  if (!r.ok) throw new Error(`API /vehicles ${r.status}`);
  return r.json();
}

/** The values the filter controls may offer, read from the catalogue, never hard-coded. */
export async function getVehicleFacets(): Promise<VehicleFacets> {
  const r = await fetch(`${base()}/vehicles/facets`, { next: { revalidate: 300 } });
  if (!r.ok) throw new Error(`API /vehicles/facets ${r.status}`);
  return r.json();
}
export async function getVehicle(id: string): Promise<VehicleDetail | null> {
  const r = await fetch(`${base()}/vehicles/${id}`, { next: { revalidate: 60 } });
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
