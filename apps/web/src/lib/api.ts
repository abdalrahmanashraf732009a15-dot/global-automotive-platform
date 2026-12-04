export interface VehicleSummary {
  id: string;
  make: string;
  model: string;
  year: number;
  trim: string;
  bodyStyle: string | null;
  contentLevel: number;
  verificationStatus: string;
}
export interface VehicleDetail extends VehicleSummary {
  market: string;
  engine: Record<string, number | string | null>;
  dimensions: Record<string, number | null> | null;
  sources: { name: string; url: string | null; retrievedAt: string | null }[];
  media: unknown[];
}
const base = () => process.env.API_URL ?? 'http://localhost:4000';

export async function listVehicles(
  make?: string,
): Promise<{ items: VehicleSummary[]; total: number }> {
  const q = make ? `?make=${encodeURIComponent(make)}` : '';
  const r = await fetch(`${base()}/vehicles${q}`, { next: { revalidate: 60 } });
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

/** Standard 3: the A-B comparison between two saved builds. */
export async function compareBuilds(a: string, b: string): Promise<BuildComparison | null> {
  const r = await fetch(`${base()}/builds/${a}/compare/${b}`, { next: { revalidate: 30 } });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error(`API /builds/${a}/compare/${b} ${r.status}`);
  return r.json();
}
