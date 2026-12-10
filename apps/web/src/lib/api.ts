export interface VehicleSummary {
  id: string;
  make: string;
  model: string;
  year: number;
  trim: string;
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
}
export interface VehicleDetail extends VehicleSummary {
  engine: Record<string, number | string | null>;
  dimensions: Record<string, number | null> | null;
  sources: { name: string; url: string | null; retrievedAt: string | null }[];
  media: unknown[];
}
const base = () => process.env.API_URL ?? 'http://localhost:4000';

export interface VehicleFilters {
  make?: string;
  /** Free text over make, model and trim. */
  q?: string;
  /** Body style, lowercase: "coupe", "suv", "hatchback". */
  body?: string;
  /** Two-letter market code, e.g. "US" or "EU". */
  market?: string;
  /** Price band. No vehicle carries a price yet, so the API reports the band as ignored. */
  price?: string;
}
export interface VehicleListResult {
  items: VehicleSummary[];
  total: number;
  /** True when a price band was asked for and could not be applied. */
  priceFilterIgnored?: boolean;
}
export async function listVehicles(filters: VehicleFilters = {}): Promise<VehicleListResult> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, String(value));
  }
  const qs = params.toString();
  const r = await fetch(`${base()}/vehicles${qs ? `?${qs}` : ''}`, { next: { revalidate: 60 } });
  if (!r.ok) throw new Error(`API /vehicles ${r.status}`);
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
