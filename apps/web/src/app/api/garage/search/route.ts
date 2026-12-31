import { garageProxy } from '@/lib/garage-proxy';

/**
 * GET /api/garage/search?q=... -> GET /vehicles?q=...&take=12
 *
 * The garage picker searches the API catalogue, because a garage row keys on
 * a vehicle_configuration id. Only the free-text query is forwarded, capped
 * and normalised; nothing else the caller tacked on reaches the API.
 */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 64);
  if (!q) return Response.json({ items: [] });
  return garageProxy(req, `/vehicles?q=${encodeURIComponent(q)}&take=12`);
}
