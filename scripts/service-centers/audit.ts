/** Read-only report data: pnpm --filter @gap/db exec tsx ../../scripts/service-centers/audit.ts */
import {
  CENTER_SOURCES,
  VERIFIED_CENTERS,
  evidenceFor,
  type FieldEvidence,
  type MissingField,
} from './centers.js';
import { validateCenters } from './validator.js';

const check = validateCenters(VERIFIED_CENTERS);
if (!check.ok) throw new Error(check.errors.join('\n'));

const fields: readonly MissingField[] = ['address', 'phone', 'city', 'openingHours'];
const sources = new Map<string, number>();
const brands = new Map<string, number>();
const cites = new Map<string, Set<string>>();
const use = (row: string, citation: FieldEvidence | null | undefined) => {
  if (!citation) return;
  const rows = cites.get(citation.sourceKey) ?? new Set<string>();
  rows.add(row);
  cites.set(citation.sourceKey, rows);
};
const incomplete: { name: string; fields: Partial<Record<MissingField, string>> }[] = [];
for (const row of VERIFIED_CENTERS) {
  const listing = evidenceFor(row, 'name')!;
  sources.set(listing.sourceKey, (sources.get(listing.sourceKey) ?? 0) + 1);
  for (const field of ['name', ...fields] as const) use(row.name, evidenceFor(row, field));
  for (const brand of row.brands) {
    brands.set(brand, (brands.get(brand) ?? 0) + 1);
    use(row.name, row.brandEvidence[brand]);
  }
  use(row.name, row.serviceEvidence);
  for (const e of row.support ?? []) use(row.name, e);
  if (fields.some((f) => row[f] === null))
    incomplete.push({ name: row.name, fields: row.unavailable });
}
const primaryByType: Record<string, number> = {};
const evidencePagesByType: Record<string, number> = {};
for (const [key, count] of sources) {
  const src = CENTER_SOURCES[key]!;
  primaryByType[src.type] = (primaryByType[src.type] ?? 0) + count;
}
for (const key of cites.keys()) {
  const src = CENTER_SOURCES[key]!;
  evidencePagesByType[src.type] = (evidencePagesByType[src.type] ?? 0) + 1;
}
const data = {
  total: VERIFIED_CENTERS.length,
  placeholders: VERIFIED_CENTERS.filter((row) => 'isPlaceholder' in row || 'is_placeholder' in row)
    .length,
  incomplete: incomplete.length,
  complete: VERIFIED_CENTERS.length - incomplete.length,
  coverage: Object.fromEntries(
    fields.map((f) => [f, VERIFIED_CENTERS.filter((row) => row[f] !== null).length]),
  ),
  arabic: {
    nameAr: VERIFIED_CENTERS.filter((row) => row.nameAr !== null).length,
    cityAr: VERIFIED_CENTERS.filter((row) => (row.cityAr ?? null) !== null).length,
    both: VERIFIED_CENTERS.filter((row) => row.nameAr !== null && (row.cityAr ?? null) !== null)
      .length,
    nameArSourced: VERIFIED_CENTERS.filter((row) => evidenceFor(row, 'nameAr')).length,
    cityArSourced: VERIFIED_CENTERS.filter((row) => evidenceFor(row, 'cityAr')).length,
    nameArNeedsReview: VERIFIED_CENTERS.filter((row) => row.nameAr === null).length,
  },
  hoursByScope: Object.fromEntries(
    ['service', 'branch'].map((scope) => [
      scope,
      VERIFIED_CENTERS.filter((row) => row.openingHoursScope === scope).length,
    ]),
  ),
  multiBrand: VERIFIED_CENTERS.filter((r) => r.brands.length > 1).length,
  brands: Object.fromEntries(brands),
  primaryByType,
  evidencePagesByType,
  sources: [...cites.entries()].map(([key, rows]) => ({
    ...CENTER_SOURCES[key],
    primary: sources.get(key) ?? 0,
    citedBy: rows.size,
  })),
  missing: incomplete,
};
console.log(JSON.stringify(data, null, 2));
