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

/** A market the catalogue can show cars for: in the launch scope and holding rows. Anything
 *  else gets the "no data for this market" message, never an empty list that looks like a
 *  filter that matched nothing, and never another market's cars. `hasData` alone is not enough:
 *  a market can hold rows and still be outside the launch (Germany, the Middle East). */
export function marketAvailable(market: MarketSummary | undefined): boolean {
  return Boolean(market && market.inScope && market.hasData);
}
