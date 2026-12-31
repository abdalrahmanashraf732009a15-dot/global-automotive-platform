import { garageProxy } from '@/lib/garage-proxy';
import { garageAddId } from '@/lib/garage-link';
import { apiWithAuth } from '@/lib/server-auth';
import { closedSurfaceBody } from '@/lib/surface-flags';

/**
 * GET /api/garage/search?q=... -> GET /vehicles?q=...&take=12
 * GET /api/garage/search?id=<uuid> -> that one catalogue configuration
 *
 * The garage picker searches the API catalogue, because a garage row keys on
 * a vehicle_configuration id. Only the capped free-text query, or one exact
 * configuration id from a car/compare deep link, reaches the API; nothing
 * else the caller tacked on is forwarded. The exact-id form exists so a
 * preselected car is verified as itself, never replaced by the first
 * same-model search result. Both forms refuse while the garage surface is
 * closed, before any API call.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const id = garageAddId(params.get('id') ?? undefined);
  if (id) {
    const closed = closedSurfaceBody('garage');
    if (closed) return Response.json(closed, { status: 403 });
    let res: Response;
    try {
      res = await apiWithAuth(`/vehicles/${encodeURIComponent(id)}`);
    } catch {
      return Response.json({ code: 'API_UNREACHABLE' }, { status: 502 });
    }
    if (!res.ok) {
      const text = await res.text();
      return new Response(text, {
        status: res.status,
        headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
      });
    }
    const car = (await res.json().catch(() => null)) as {
      id?: unknown;
      make?: unknown;
      model?: unknown;
      trim?: unknown;
      year?: unknown;
    } | null;
    if (!car || car.id !== id || typeof car.make !== 'string' || typeof car.model !== 'string') {
      return Response.json({ items: [] });
    }
    return Response.json({
      items: [
        {
          id,
          make: car.make,
          model: car.model,
          trim: typeof car.trim === 'string' ? car.trim : null,
          year: typeof car.year === 'number' ? car.year : null,
        },
      ],
    });
  }
  const q = (params.get('q') ?? '').trim().slice(0, 64);
  if (!q) return Response.json({ items: [] });
  return garageProxy(req, `/vehicles?q=${encodeURIComponent(q)}&take=12`);
}
