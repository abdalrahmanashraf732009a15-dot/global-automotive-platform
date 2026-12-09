import { expect, type APIRequestContext } from '@playwright/test';
import { PAGE_SIZE } from '../src/lib/vehicle-query';

/**
 * The catalogue the tests are looking at, read from the API the pages read.
 *
 * The e2e database is filled by the dataset importer (`packages/db/src/dataset/import.ts`),
 * the only writer the product has: the pages under test render what the importer wrote, and
 * these helpers ask the same API for the same rows so an assertion can say what the page must
 * show instead of naming a number that was true for a five-car fixture. `importedCatalogue`
 * below is the gate that refuses to run against `packages/db/seed/vehicles.json`.
 */

export const API = process.env.API_URL ?? 'http://localhost:4000';

export interface VehicleSummary {
  id: string;
  make: string;
  makeSlug: string;
  makeNameAr: string | null;
  model: string;
  modelSlug: string;
  modelNameAr: string | null;
  year: number | null;
  variant: string;
  contentLevel: number;
  specsKnown: number;
  specsTotal: number;
  startingPrice?: {
    currency: string;
    amountMin: number | null;
    amountMax: number | null;
    isStarting: boolean;
  } | null;
}

export interface VehicleList {
  items: VehicleSummary[];
  total: number;
  take: number;
  skip: number;
}

type Query = Record<string, string | number>;

const queryString = (query: Query): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) params.set(key, String(value));
  return params.toString();
};

/** One page of the catalogue, as the API answers it. Defaults to the page size the list uses. */
export async function catalogue(
  request: APIRequestContext,
  query: Query = {},
): Promise<VehicleList> {
  const search = queryString({ take: PAGE_SIZE, ...query });
  const res = await request.get(`${API}/vehicles?${search}`);
  expect(res.ok(), `GET /vehicles?${search} answered ${res.status()}`).toBeTruthy();
  return (await res.json()) as VehicleList;
}

/** Every row the catalogue holds, page by page at the API's largest page. */
export async function allCars(request: APIRequestContext): Promise<VehicleSummary[]> {
  const first = await catalogue(request, { take: 100 });
  const rows = [...first.items];
  while (rows.length < first.total) {
    const next = await catalogue(request, { take: 100, skip: rows.length });
    expect(
      next.items.length,
      `the API returned an empty page at skip=${rows.length}`,
    ).toBeGreaterThan(0);
    rows.push(...next.items);
  }
  return rows;
}

export async function brandSlugs(request: APIRequestContext): Promise<string[]> {
  const res = await request.get(`${API}/vehicles/brands`);
  expect(res.ok(), `GET /vehicles/brands answered ${res.status()}`).toBeTruthy();
  const body = (await res.json()) as { brands: { slug: string; name: string }[] };
  return body.brands.map((b) => b.slug);
}

/**
 * The ten brands the canonical dataset covers (data/vehicles, one directory per make). A
 * catalogue that does not hold every one of them was not built by the importer: the hand-written
 * seed in packages/db/seed/vehicles.json holds five cars across five brands, none of them Nissan,
 * MG or Chery.
 */
export const DATASET_BRANDS = [
  'audi',
  'bmw',
  'chery',
  'chevrolet',
  'lexus',
  'mercedes-benz',
  'mg',
  'mitsubishi',
  'nissan',
  'toyota',
];

/**
 * Fails, with the reason, when the database under test is not the imported catalogue. Called by
 * every test that reads the list, so a suite that quietly went back to the five-car seed cannot
 * pass by agreeing with itself.
 */
export async function importedCatalogue(request: APIRequestContext): Promise<VehicleList> {
  const all = await catalogue(request);
  expect(
    all.total,
    'the e2e database is not the imported catalogue: it holds fewer cars than one page of the ' +
      'list. Run the dataset importer (packages/db/src/dataset/import.ts) for every batch in ' +
      'data/batches before this suite, not packages/db/src/seed.ts.',
  ).toBeGreaterThan(PAGE_SIZE);
  const slugs = await brandSlugs(request);
  for (const slug of DATASET_BRANDS) {
    expect(slugs, `the catalogue holds no ${slug}, so it is not the imported dataset`).toContain(
      slug,
    );
  }
  return all;
}
