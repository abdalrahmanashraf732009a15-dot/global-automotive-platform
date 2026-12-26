/**
 * The catalogue's single client.
 *
 * Every page that prints a car reads it from here, and every read in here goes to
 * the API, which reads Postgres. Nothing in the web app opens a data file any
 * more: the committed snapshot that used to sit in `src/data` was read by some
 * pages and not others, so the same car could be one year, one price or one trim
 * on the grid and another on its own page, and the site had two truths about one
 * record.
 *
 * There is deliberately no fallback. If the API is down these functions reject
 * and the page says the catalogue did not answer; reading the snapshot instead
 * would hide a broken API behind a page that still looks right, which is the bug
 * this module exists to remove.
 */
import type { DiagSink } from './diag-types';
import {
  getVehicle,
  listAllVehicles,
  listCatalogueFacets,
  listVehicles,
  type CatalogueFacetsResponse,
  type VehicleDetail,
  type VehicleFilters,
  type VehicleListResult,
  type VehicleSummary,
} from './api';

export type {
  CatalogueFacetsResponse,
  VehicleDetail,
  VehicleFilters,
  VehicleListResult,
  VehicleSummary,
};
/* The one error a page distinguishes: a request that ran out of time is a
   different fact from a refusal, and a page that says which one happened is
   reading the same module as the data. */
export { ApiTimeoutError } from './api';

/**
 * Every vehicle the catalogue holds, in the API's own order.
 *
 * The list endpoint pages at 100, so this walks the pages rather than printing
 * the first hundred and calling it the catalogue.
 */
export async function getAllVehicles(): Promise<VehicleSummary[]> {
  return (await listAllVehicles()).items;
}

/**
 * One vehicle by id, or null when the catalogue has no such record.
 *
 * A 404 and a malformed id are both "no such car": the caller turns null into
 * the not-found page and never into an empty car.
 */
export async function getVehicleById(id: string): Promise<VehicleDetail | null> {
  if (!id) return null;
  return getVehicle(id);
}

/**
 * The catalogue's own search: the free-text clause runs in the database
 * (`search_catalog`, pg_trgm plus unaccent, with the Arabic folding), not over a
 * list held in memory, so a visitor reaches the same rows the API would return.
 */
export async function searchVehicles(
  query: string,
  options: { take?: number; skip?: number } = {},
): Promise<VehicleListResult> {
  return listVehicles({ q: query, ...options });
}

/**
 * The list endpoint with the filters it accepts, for a page whose controls map
 * one to one onto them (the advanced search).
 */
export async function queryVehicles(
  filters: VehicleFilters = {},
  diagSink?: DiagSink,
): Promise<VehicleListResult> {
  return listVehicles(filters, diagSink);
}

/**
 * Narrow a list the page already holds.
 *
 * This is not a second source of truth: it applies the same rules the API's
 * filters apply to a list that came from the API a moment ago, for the places a
 * page has to narrow in the request it is already rendering (the markets page's
 * country and text controls). A page that can ask the API instead should; nothing
 * here invents a value or fills a missing one in.
 *
 * There is no price and no market filter (order 060 WP55/WP56): the API answers
 * with neither, so a control for either could only narrow nothing.
 */
export function filterVehicles(
  vehicles: VehicleSummary[],
  filters: VehicleFilters = {},
): VehicleSummary[] {
  const lower = (value: string | null | undefined) => (value ?? '').trim().toLowerCase();
  const make = lower(filters.make);
  const model = lower(filters.model);
  const body = lower(filters.body);
  const fuel = lower(filters.fuel);
  const transmission = lower(filters.transmission);
  const q = lower(filters.q);

  const kept = vehicles.filter((v) => {
    if (make && lower(v.makeSlug) !== make && lower(v.make) !== make) return false;
    /* A model slug is per brand since 0046, so this matches every brand's model with
       that slug; `make` is the filter that narrows it to one brand. */
    if (model && lower(v.modelSlug) !== model && lower(v.model) !== model) return false;
    if (body && lower(v.bodyStyle) !== body) return false;
    if (fuel && lower(v.fuelType) !== fuel) return false;
    if (transmission && lower(v.transmissionType) !== transmission) return false;
    if (filters.year != null && v.year !== filters.year) return false;
    if (q && !`${v.make} ${v.model} ${v.trim ?? ''}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const sorted = [...kept];
  switch (filters.sort) {
    case 'year-desc':
      sorted.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
      break;
    case 'year-asc':
      sorted.sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
      break;
    case 'power-desc':
      sorted.sort((a, b) => (b.powerHp ?? -Infinity) - (a.powerHp ?? -Infinity));
      break;
    default:
      break;
  }

  const skip = filters.skip ?? 0;
  return filters.take != null ? sorted.slice(skip, skip + filters.take) : sorted.slice(skip);
}

/** The controls the catalogue page offers, from the catalogue itself. */
export async function getCatalogueFacets(): Promise<CatalogueFacetsResponse> {
  return listCatalogueFacets();
}
