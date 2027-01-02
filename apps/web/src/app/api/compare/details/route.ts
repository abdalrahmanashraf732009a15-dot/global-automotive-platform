import { getTranslations } from 'next-intl/server';
import { loadCompareDetails, parseCompareDetailsParams } from '@/lib/compare-item';
import { displayState } from '@/lib/image-display-db';

/**
 * GET /api/compare/details?locale=ar|en&ids=<uuid>,... (1–4)
 *   -> 200 { items, missing } in request order
 *   -> 400 { code: 'INVALID_IDS' } for a malformed request
 *   -> 502 { code: 'COMPARE_DETAILS_UNAVAILABLE' } when the catalogue does
 *      not answer — never folded into `missing`, which means the car is gone.
 *
 * The compare page used to serialize the whole catalogue into its HTML so
 * the board could compare any car; now the page carries a thin picker and
 * the board asks here for the picked cars' figures only. The item is built
 * by the same server function the page uses for its initial selection, so
 * the two paths cannot disagree. Nothing is cached at this layer: a car's
 * figures or picture gate may change, and the board keeps its own session
 * cache.
 */
export async function GET(request: Request) {
  const parsed = parseCompareDetailsParams(new URL(request.url).searchParams);
  if (!parsed) {
    return Response.json(
      { code: 'INVALID_IDS' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  try {
    const [display, ui] = await Promise.all([
      displayState(),
      getTranslations({ locale: parsed.locale, namespace: 'ui' }),
    ]);
    const { items, missing } = await loadCompareDetails(parsed.ids, {
      locale: parsed.locale,
      display,
      translate: (key) => ui(key as Parameters<typeof ui>[0]),
    });
    return Response.json({ items, missing }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json(
      { code: 'COMPARE_DETAILS_UNAVAILABLE' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
