/**
 * Deep link into the branch-review garage with one catalogue configuration
 * preselected. The id is the vehicle_configuration id the garage API keys
 * on; the query is only the human-readable search text shown in the picker.
 * Nothing is saved by following the link: the signed-in user still reviews
 * the chosen car and presses the add button in the garage.
 */
export function garageAddHref(
  locale: string,
  car: { id: string; make: string; model: string; trim?: string | null; year?: number | null },
): string {
  const q = [car.make, car.model, car.trim, car.year ? String(car.year) : null]
    .filter(Boolean)
    .join(' ')
    .slice(0, 64);
  const params = new URLSearchParams({ add: car.id, q });
  return `/${locale}/garage?${params.toString()}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The preselected configuration id from a garage URL, or null. */
export function garageAddId(value: string | string[] | undefined): string | null {
  return typeof value === 'string' && UUID.test(value) ? value : null;
}

/** The picker text from a garage URL, capped like the search proxy caps it. */
export function garageAddQuery(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value.trim().slice(0, 64) : '';
}
