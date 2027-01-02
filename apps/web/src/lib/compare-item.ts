import 'server-only';
import { getVehicle, type VehicleSummary } from '@/lib/api';
import { toCatalogueItem, type CatalogueItem } from '@/lib/catalogue-item';
import type { DisplayState } from '@/lib/image-display';
import { resolveSpecLabel, specLabel, type SpecKind } from '@/lib/spec-labels';
import { vehiclePhoto } from '@/lib/vehicle-photos';

/**
 * One car as the compare board needs it, built on the server in exactly one
 * place: the compare page (for the cars its address asked for) and
 * GET /api/compare/details (for a car picked after the page loaded) both call
 * this, so a figure or a picture cannot differ between the two paths.
 *
 * The board is a client component, so every field below is serialized to the
 * browser. Null fields and the card-only image/illustrative/widthMm are
 * stripped — the board reads an absent field exactly as it read a null one.
 * Enum-ish values print their approved label, not the record's raw word: the
 * board cannot resolve message keys, so body/segment/fuel/drivetrain are
 * localized here with the caller's `ui` translator. Transmission stays the
 * record's free text, per the spec-labels ruling. The picture is the render
 * first, then the row's own catalogue picture, then the placeholder, under
 * the same display gate the page always applied.
 */
export type CompareItemData = { id: string; make: string; model: string } & Partial<
  Omit<CatalogueItem, 'id' | 'make' | 'model' | 'image' | 'illustrative' | 'widthMm'>
>;

export function toCompareItem(
  vehicle: VehicleSummary,
  display: DisplayState,
  locale: 'ar' | 'en',
  translate: (key: string) => string,
): CompareItemData {
  const specText = (kind: SpecKind, value: string | null | undefined) =>
    value == null
      ? null
      : (resolveSpecLabel(specLabel(kind, value, locale), translate)?.text ?? value);
  const item = toCatalogueItem(vehicle, display);
  const localized = {
    ...item,
    bodyStyle: specText('body', item.bodyStyle),
    segment: specText('segment', item.segment),
    fuelType: specText('fuel', item.fuelType),
    electrification: specText('electrification', item.electrification),
    bodySubtype: specText('bodySubtype', item.bodySubtype),
    drivetrain: specText('drive', item.drivetrain),
    transmission: specText('transmission', item.transmission),
    photo: item.photo ?? vehiclePhoto(item, display),
  };
  return Object.fromEntries(
    Object.entries(localized).filter(
      ([key, value]) =>
        value != null && key !== 'image' && key !== 'illustrative' && key !== 'widthMm',
    ),
  ) as CompareItemData;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The compare-details request as asked: a locale the site publishes and
 * 1–4 car ids, each a UUID (the shape the API's own ParseUUIDPipe accepts).
 * Anything else is null, and the route answers 400 — a malformed request is
 * never silently trimmed into a different comparison. Duplicates fold,
 * order is the request's.
 */
export function parseCompareDetailsParams(params: URLSearchParams): {
  locale: 'ar' | 'en';
  ids: string[];
} | null {
  const locale = params.get('locale');
  if (locale !== 'ar' && locale !== 'en') return null;
  const raw = params.get('ids');
  if (raw == null) return null;
  const parts = raw.split(',').map((part) => part.trim());
  if (parts.length < 1 || parts.length > 4) return null;
  if (parts.some((part) => !UUID.test(part))) return null;
  return { locale, ids: [...new Set(parts)] };
}

/**
 * The details for the asked ids, in request order. An id the catalogue no
 * longer carries is named in `missing`; an upstream failure rejects, so the
 * caller can say the details are unavailable instead of pretending the car
 * is gone. The reads run in parallel: four cars must not cost four waits.
 */
export async function loadCompareDetails(
  ids: string[],
  options: {
    locale: 'ar' | 'en';
    display: DisplayState;
    translate: (key: string) => string;
    /** Injectable for tests; production reads the API. */
    fetchVehicle?: (id: string) => Promise<VehicleSummary | null>;
  },
): Promise<{ items: CompareItemData[]; missing: string[] }> {
  const fetchVehicle = options.fetchVehicle ?? getVehicle;
  const vehicles = await Promise.all(ids.map((id) => fetchVehicle(id)));
  const items: CompareItemData[] = [];
  const missing: string[] = [];
  vehicles.forEach((vehicle, index) => {
    if (vehicle == null) missing.push(ids[index]);
    else items.push(toCompareItem(vehicle, options.display, options.locale, options.translate));
  });
  return { items, missing };
}
