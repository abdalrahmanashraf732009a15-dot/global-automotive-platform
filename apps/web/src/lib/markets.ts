import type { VehicleSummary } from './api';

const base = () => process.env.API_URL ?? 'http://localhost:4000';

/** One market the catalogue serves. `hasData` is computed by the API from the catalogue, so a
 *  market that is listed but empty can be shown as such instead of implying coverage. */
export type MarketSummary = {
  code: string;
  name: string;
  notes: string | null;
  inScope: boolean;
  hasData: boolean;
  models: number;
  trims: number;
};

export async function listMarkets(): Promise<MarketSummary[]> {
  const r = await fetch(`${base()}/vehicles/markets`, { next: { revalidate: 60 } });
  if (!r.ok) throw new Error(`API /vehicles/markets ${r.status}`);
  const body = (await r.json()) as { markets: MarketSummary[] };
  return body.markets;
}

export async function listVehicles(
  opts: { make?: string; market?: string } = {},
): Promise<{ items: VehicleSummary[]; total: number }> {
  const params = new URLSearchParams();
  if (opts.make) params.set('make', opts.make);
  if (opts.market) params.set('market', opts.market);
  const q = params.size ? `?${params.toString()}` : '';
  const r = await fetch(`${base()}/vehicles${q}`, { next: { revalidate: 60 } });
  if (!r.ok) throw new Error(`API /vehicles ${r.status}`);
  return r.json();
}
