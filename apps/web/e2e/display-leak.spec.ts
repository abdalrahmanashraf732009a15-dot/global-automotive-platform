import { expect, test } from '@playwright/test';

/**
 * The display record stays on the server.
 *
 * A picture is shown only when its `media_assets` row says so: `display_status`,
 * a displayable licence, a verifier, the day it was verified and a reason. Four
 * routes used to hand that whole record to a client component, so it travelled
 * inside the page: every key, every field, and the rows of pictures the site is
 * not allowed to show. The fix moved the decision to the server, which now passes
 * a finished photo and one boolean.
 *
 * Each route is checked in this order, and the order is the point:
 *
 *   1. the route answered 200;
 *   2. it drew a car card of its own kind, so a page that renders nothing cannot
 *      pass by being empty;
 *   3. no field of the record appears as a JSON key in the raw response body, and
 *      none appears in the page the browser holds. The two checks are separate:
 *      the first catches the payload, the second catches the hydrated page.
 *
 * A field is looked for as a JSON key (`"display_status":` and its escaped form
 * `\"display_status\":`), never as a bare word.
 *
 * `reason` and `licence` are excluded on purpose. Both are ordinary English words
 * that also appear as message-catalogue keys (`messages/en.json`,
 * `messages/ar.json`, five times each), and next-intl serialises that catalogue
 * into every page, so `"reason":` is in the payload of a page that leaked nothing.
 * The first version of this guard checked it and failed on all four routes for
 * exactly that reason. A leaked display row always carries `display_status`, which
 * is the field this guard keys on.
 *
 * COVERAGE GAP, what this guard does not prove: that a displayed picture was
 * drawn. `packages/db/seed/vehicles.json` holds five cars and no image key, so
 * every card draws `span.vphoto-missing` and no `<img>`. Asserting a picture
 * would need a seed change, which this guard deliberately does not make; the
 * picture half belongs with that decision, not here.
 */

type Route = {
  name: string;
  path: string;
  /** The card this route draws a car with, as its own markup names it. */
  card: string;
  /** The board opens with nothing chosen (T09), so this route draws its card only
   *  after a car is picked from an empty slot. */
  pickFirst?: boolean;
};

const ROUTES: Route[] = [
  { name: 'home', path: '/en', card: '.featured li .vehcard-media' },
  { name: 'cars', path: '/en/cars', card: 'ul.cat-grid > li.vehcard .vehcard-media' },
  {
    name: 'search',
    path: '/en/search?make=honda',
    card: 'ul.cat-grid > li.vehcard .vehcard-media',
  },
  {
    name: 'compare',
    path: '/en/cars/compare',
    card: 'ul.cmp-cards > li.cmp-card .cmp-card-media',
    pickFirst: true,
  },
  { name: 'cars-ar', path: '/ar/cars', card: 'ul.cat-grid > li.vehcard .vehcard-media' },
];

/**
 * The record's field names that cannot mean anything else on a page: the status
 * that decides a picture, who verified it, and when. `reason` and `licence` are
 * left out for the reason stated above.
 */
const RECORD_FIELDS = ['display_status', 'verified_by', 'verified_at'];

/**
 * Whether the text carries the field as a JSON key. The quote is escaped or not,
 * because the server-rendered payload escapes it and a plain JSON body does not;
 * either way it is a key, and either way it is the record.
 */
function carriesKey(text: string, field: string): boolean {
  return new RegExp(String.raw`\\?"${field}\\?"\s*:`).test(text);
}

test.describe('the display record does not reach the browser', () => {
  for (const route of ROUTES) {
    test(`${route.name}: ${route.path} serves no display record`, async ({ page }) => {
      const response = await page.request.get(route.path);
      expect(response.status(), `${route.name}: ${route.path} answers 200`).toBe(200);
      const raw = await response.text();

      await page.goto(route.path);
      if (route.pickFirst) {
        await page.locator('ul.cmp-cards li.cmp-add select').first().selectOption({ index: 1 });
      }
      await expect(
        page.locator(route.card).first(),
        `${route.name}: a car card of its own kind is drawn`,
      ).toBeVisible();

      const inRaw = RECORD_FIELDS.filter((field) => carriesKey(raw, field));
      expect(
        inRaw,
        `${route.name}: the raw response body carries these record keys as JSON keys`,
      ).toEqual([]);

      const html = await page.content();
      const inDom = RECORD_FIELDS.filter((field) => carriesKey(html, field));
      expect(
        inDom,
        `${route.name}: the rendered page carries these record keys as JSON keys`,
      ).toEqual([]);
    });
  }
});
