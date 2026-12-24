import { expect, test } from '@playwright/test';
import { Client } from 'pg';

/**
 * The display record does not reach the page.
 *
 * Every picture on the site is shown only when its `media_assets` row says so:
 * `display_status`, a displayable licence, a verifier, a date and a reason. The
 * four routes below used to hand that whole record to a client component, so it
 * travelled inside the page — every key, every field, and the rows of pictures
 * the site is not allowed to show.
 *
 * This reads the HTML the server actually produced, on the built application,
 * against the database the CI job started. Two things, in this order:
 *
 *   1. the state the pages read is not empty: it carries at least one displayed
 *      picture and at least one withheld one, and each route really drew a
 *      picture. Without that, "no field reached the page" would be true of a page
 *      that had nothing to leak, and the test would pass for the wrong reason;
 *   2. only then, that none of the record's five fields, and none of the withheld
 *      pictures' keys, appear in that HTML.
 *
 * A failure says which route and which check, and never prints a value, a key or
 * the page itself: the page is the thing that used to leak, and a log is a page.
 */

const ROUTES = [
  { path: '/en', name: 'home' },
  { path: '/en/cars', name: 'cars' },
  { path: '/en/search', name: 'search' },
  { path: '/en/cars/compare', name: 'compare' },
] as const;

/** The record's own field names. None of them belongs in a page. */
const RECORD_FIELDS = ['display_status', 'verified_by', 'verified_at', 'licence', 'reason'];

/** What a picture the gate allowed looks like in the markup. */
const SHOWN_MARKER = '/cars/840/';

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

let displayedCount = 0;
let withheldKeys: string[] = [];

test.beforeAll(async () => {
  const client = new Client({ connectionString: connectionString() });
  await client.connect();
  try {
    const counts = await client.query<{ shown: string; hidden: string }>(
      `SELECT count(*) FILTER (WHERE display_status = 'displayed') AS shown,
              count(*) FILTER (WHERE display_status <> 'displayed') AS hidden
         FROM media_assets`,
    );
    const row = counts.rows[0];
    displayedCount = Number(row?.shown ?? 0);
    const hiddenCount = Number(row?.hidden ?? 0);
    /* The fixture has to answer both ways, or this test proves nothing. */
    if (displayedCount < 1 || hiddenCount < 1) {
      fail(
        'the display state is not a two-way fixture: it needs at least one displayed row and at least one withheld row',
      );
    }
    const withheld = await client.query<{ storage_key: string }>(
      `SELECT storage_key FROM media_assets WHERE display_status <> 'displayed'`,
    );
    withheldKeys = withheld.rows.map((r) => r.storage_key);
    if (withheldKeys.length < 1) fail('no withheld picture key was read to look for');
  } finally {
    await client.end();
  }
});

test('the state the pages read has both answers, so the guard is not vacuous', () => {
  expect(displayedCount).toBeGreaterThan(0);
  expect(withheldKeys.length).toBeGreaterThan(0);
});

for (const route of ROUTES) {
  test(`${route.name}: the page drew a picture, and carries no field of the record`, async ({
    page,
  }) => {
    const response = await page.request.get(route.path);
    if (!response.ok()) fail(`${route.name}: the route did not answer`);
    const html = await response.text();

    /* 1. The page shows a picture the gate allowed. A page that drew nothing
          cannot prove that a leaked record was withheld from it. */
    if (!html.includes(SHOWN_MARKER)) {
      fail(`${route.name}: the page drew no picture the display gate allowed`);
    }

    /* 2. A withheld picture's own key is nowhere in the page. */
    for (const key of withheldKeys) {
      if (html.includes(key)) fail(`${route.name}: the page carries the key of a withheld picture`);
    }

    /* 3. And no field of the record reached it. */
    for (const field of RECORD_FIELDS) {
      if (html.includes(field))
        fail(`${route.name}: the page carries a field of the display record`);
    }
  });
}
