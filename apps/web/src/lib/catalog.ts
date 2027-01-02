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
import {
  API_TIMEOUT_MS,
  ApiStatusError,
  ApiTimeoutError,
  getVehicle,
  listAllVehicles,
  listCatalogueFacetsAnswer,
  listVehicles,
  listVehiclesAnswer,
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

/* The budget the search page's two requests share. A page that waits five seconds for
   the controls and then five for the list has waited ten, and the visitor sees a page
   that has not answered. */
export const SEARCH_BUDGET_MS = API_TIMEOUT_MS;

/**
 * One redacted line per request: a fixed name, the duration, the outcome and how many
 * rows came back. Never the url, the query, a header, a cookie or a token — the line is
 * written to the server log, and a CI job copies it into an artifact anyone can read.
 */
function writeLine(
  rid: string,
  name: string,
  ms: number,
  outcome: string,
  items: number | null,
  status: number | null,
) {
  console.log(`[search-trace] ${JSON.stringify({ v: 1, rid, name, ms, outcome, items, status })}`);
}

/**
 * The HTTP status each answer came back with, keyed by the body the request returned. A
 * WeakMap, so two renders answering at the same time never read each other's status, and
 * so nothing is added to a body a page passes on.
 */
const ANSWER_STATUS = new WeakMap<object, number>();

function rememberAnswer<T>(body: T, status: number): T {
  if (body !== null && typeof body === 'object') ANSWER_STATUS.set(body as object, status);
  return body;
}

/** The status behind a value, or null when this value never came with one. */
function answerStatus(value: unknown): number | null {
  if (value === null || typeof value !== 'object') return null;
  return ANSWER_STATUS.get(value as object) ?? null;
}

/** What one page render knows about the requests it started, and what it has logged. */
export interface SearchTrace {
  rid: string;
  requests: Map<string, { startedAt: number; settled: boolean; logged: boolean }>;
}

export function newSearchTrace(rid: string): SearchTrace {
  return { rid, requests: new Map() };
}

/**
 * Run one request and write its line when it settles — and only then. `logged` closes the
 * request on its first line, so neither a second settle nor a late settle can write one.
 */
export function traced<T>(
  trace: SearchTrace,
  name: 'facets' | 'vehicles',
  run: () => Promise<T>,
  count: (value: T) => number,
): Promise<T> {
  const state = { startedAt: Date.now(), settled: false, logged: false };
  trace.requests.set(name, state);
  return run().then(
    (value) => {
      state.settled = true;
      if (!state.logged) {
        state.logged = true;
        writeLine(
          trace.rid,
          name,
          Date.now() - state.startedAt,
          'ok',
          count(value),
          answerStatus(value),
        );
      }
      return value;
    },
    (error: unknown) => {
      state.settled = true;
      if (!state.logged) {
        state.logged = true;
        writeLine(
          trace.rid,
          name,
          Date.now() - state.startedAt,
          error instanceof ApiTimeoutError ? 'timeout' : 'error',
          null,
          error instanceof ApiStatusError ? error.status : null,
        );
      }
      throw error;
    },
  );
}

/**
 * Every request still unsettled when the page stopped waiting is snapshotted as pending:
 * the page did not see it answer, so it claims no count and no completion for it.
 */
function snapshotPending(trace: SearchTrace): void {
  for (const [name, state] of trace.requests) {
    if (state.settled || state.logged) continue;
    state.logged = true;
    writeLine(trace.rid, name, Date.now() - state.startedAt, 'pending', null, null);
  }
}

/**
 * The state the page reached, in one line, tied to the same render by its id. Written last,
 * so it seals the snapshot: `reason` is present only when the state is unavailable.
 */
export function writeSearchPageLine(
  trace: SearchTrace,
  state: 'ready' | 'empty' | 'unavailable',
  reason: 'timeout' | 'error' | null,
  total: number,
  items: number,
): void {
  console.log(
    `[search-trace] ${JSON.stringify({
      v: 1,
      rid: trace.rid,
      name: 'page',
      state,
      reason,
      total,
      items,
    })}`,
  );
}

/**
 * The page's own deadline, enforced with a race rather than on the fetch: Next drops the
 * signal on its cache-revalidation path, so a signal is not a time guarantee, and a race
 * stops the page waiting without claiming that the abandoned request failed.
 */
export async function withinSearchBudget<T>(work: Promise<T>, trace: SearchTrace): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      snapshotPending(trace);
      reject(new ApiTimeoutError('/search'));
    }, SEARCH_BUDGET_MS);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * The vehicles the list walk reaches, in the API's own order.
 *
 * The list endpoint pages at 100, so this walks the pages rather than printing
 * the first hundred and calling it the catalogue — but the walk itself stops
 * at a cap (see `getAllVehiclesResult`), so past the cap this is the first
 * slice, not every vehicle. A page that prints or counts from this list must
 * use `getAllVehiclesResult` and state the cap, or narrow its query so the
 * cap cannot omit anything it needs.
 */
export async function getAllVehicles(): Promise<VehicleSummary[]> {
  return (await listAllVehicles()).items;
}

/**
 * The same walk, with the catalogue's own total beside it.
 *
 * `listAllVehicles` stops at a cap, so a page that offers the list as a
 * picker over the whole catalogue must know when it is holding only the
 * first slice: `capped` is that fact, for the page to state plainly
 * instead of silently omitting every car past the cap.
 */
export async function getAllVehiclesResult(): Promise<{
  items: VehicleSummary[];
  total: number;
  capped: boolean;
}> {
  const { items, total } = await listAllVehicles();
  return { items, total, capped: total > items.length };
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
export async function queryVehicles(filters: VehicleFilters = {}): Promise<VehicleListResult> {
  const { body, status } = await listVehiclesAnswer(filters);
  return rememberAnswer(body, status);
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
  const { body, status } = await listCatalogueFacetsAnswer();
  return rememberAnswer(body, status);
}
