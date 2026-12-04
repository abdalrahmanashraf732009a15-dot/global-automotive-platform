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
