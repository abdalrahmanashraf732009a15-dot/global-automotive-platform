import { garageProxy } from '@/lib/garage-proxy';

/** GET /api/garage/favorites?limit&offset -> GET /garage/favorites
 *  (the caller's own favorites, paginated; only the paging numbers
 *  pass through, normalised like the API normalises them). */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const intParam = (name: string, fallback: number, max: number) => {
    const n = Number(params.get(name));
    return Number.isFinite(n) ? Math.min(Math.max(Math.trunc(n), 0), max) : fallback;
  };
  return garageProxy(
    req,
    `/garage/favorites?limit=${intParam('limit', 30, 100)}&offset=${intParam('offset', 0, 100000)}`,
  );
}
