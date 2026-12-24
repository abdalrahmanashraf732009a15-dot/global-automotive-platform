import { expect, test } from '@playwright/test';
import { Client } from 'pg';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * The display record does not reach the page.
 *
 * Every picture on the site is shown only when its `media_assets` row says so:
 * `display_status`, a displayable licence, a verifier, a date and a reason. The
 * four routes below used to hand that whole record to a client component, so it
 * travelled inside the page — every key, every field, and the rows of pictures
 * the site is not allowed to show.
 *
 * Each route is checked in this order, and the order is the point:
 *
 *   1. the route answered 200, and drew a car card of its own kind;
 *   2. inside that card, an image at the path the seed's displayed catalogue
 *      picture is served from. A page that drew no picture cannot show that a
 *      leaked record was kept off it;
 *   3. only then, that no field of the record and no key of a withheld picture
 *      appears in the page's HTML.
 *
 * Nothing is written here: the state is the seed's, read from the database the CI
 * job started, and the page is read as a visitor's browser receives it. A failure
 * names the route and the check and prints no value and no page.
 */

type Route = {
  name: string;
  path: string;
  /** The card this route draws a car with, as its own markup names it. */
  card: string;
};

const ROUTES: Route[] = [
  { name: 'home', path: '/en', card: '.featured li .vehcard-media' },
  { name: 'cars', path: '/en/cars', card: 'ul.cat-grid > li.vehcard .vehcard-media' },
  { name: 'search', path: '/en/search', card: 'ul.cat-grid > li.vehcard .vehcard-media' },
  { name: 'compare', path: '/en/cars/compare', card: 'ul.cmp-cards > li.cmp-card .cmp-card-media' },
];

/** The record's own field names. None of them belongs in a page. */
const RECORD_FIELDS = ['display_status', 'verified_by', 'verified_at', 'licence', 'reason'];

/**
 * The exact files the record shows, from the two data files the seed is written
 * from: the display registry says which asset is displayed, and the generated
 * asset map says which picture file belongs to it. A pattern would only prove
 * that some catalogue picture was drawn; these names prove it was one of the
 * pictures the record allows.
 */
function displayedFiles(): string[] {
  const registry = JSON.parse(
    readFileSync(fileURLToPath(new URL('../src/data/image-display.json', import.meta.url)), 'utf8'),
  ) as { assets?: { id: string; display_status?: string }[] };
  const map = JSON.parse(
    readFileSync(
      fileURLToPath(new URL('../src/data/car-image-assets.json', import.meta.url)),
      'utf8',
    ),
  ) as { files?: Record<string, string> };
  const displayed = new Set(
    (registry.assets ?? [])
      .filter((asset) => asset.display_status === 'displayed')
      .map((asset) => asset.id),
  );
  const files = Object.entries(map.files ?? {})
    .filter(([, assetId]) => displayed.has(assetId))
    .map(([file]) => file);
  if (files.length < 1) fail('no displayed picture file could be named from the registry');
  return files;
}

function fail(message: string): never {
  throw new Error(message);
}

function connectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) fail('DATABASE_URL is not set: this guard reads the state the pages read');
  const host = new URL(url).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== 'postgres') {
    fail(
      'refusing to read the display state: DATABASE_URL does not name a local isolated database',
    );
  }
  return url;
}

/** The keys of the pictures the record withholds. Read once, for every route. */
let withheldKeys: string[] = [];

test.beforeAll(async () => {
  const client = new Client({ connectionString: connectionString() });
  await client.connect();
  try {
    const withheld = await client.query<{ storage_key: string }>(
      `SELECT storage_key FROM media_assets WHERE display_status <> 'displayed'`,
    );
    withheldKeys = withheld.rows.map((row) => row.storage_key);
  } finally {
    await client.end();
  }
});

test('the withheld keys are read, so their absence can be checked', () => {
  /* Not a fixture of this test's making: if the seed ever stops carrying a
     withheld picture, this guard must say so rather than pass on nothing. */
  if (withheldKeys.length < 1) fail('no withheld picture key was read from the seed');
  expect(withheldKeys.length).toBeGreaterThan(0);
});

for (const route of ROUTES) {
  test(`${route.name}: draws a displayed picture, and carries no field of the record`, async ({
    page,
  }) => {
    const response = await page.goto(route.path);
    if (response?.status() !== 200) fail(`${route.name}: the route did not answer 200`);

    const card = page.locator(route.card).first();
    if ((await card.count()) === 0) fail(`${route.name}: the route drew no car card`);

    const picture = card.locator('img').first();
    const src = (await picture.count()) === 0 ? '' : ((await picture.getAttribute('src')) ?? '');
    const named = displayedFiles().filter((file) => src.includes(file));
    if (named.length === 0) {
      fail(`${route.name}: the card drew no picture the display record names as displayed`);
    }

    /* From here on the page's own HTML, including the payload the client
       components receive. */
    const html = await page.content();

    for (const key of withheldKeys) {
      if (html.includes(key)) fail(`${route.name}: the page carries the key of a withheld picture`);
    }

    for (const field of RECORD_FIELDS) {
      if (html.includes(field))
        fail(`${route.name}: the page carries a field of the display record`);
    }
  });
}
