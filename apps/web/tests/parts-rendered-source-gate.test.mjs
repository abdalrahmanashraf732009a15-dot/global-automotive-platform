/* global process, fetch */
/**
 * The rendered part page, checked as HTML rather than as source.
 *
 * The source test next to this file proves the page asks whether its source may be
 * named before drawing the description; it cannot prove what the browser receives.
 * This one reads the page the server actually renders and asserts the DOM carries no
 * trace of a source it may not name - no name, no link, no printed page - while the
 * description of a source the allowlist publishes is still there.
 *
 * It needs a running app, so it runs only when PARTS_E2E_BASE names one, and skips
 * loudly otherwise. The two slugs are the ones the API suite creates: a fixture whose
 * source is blocked, and a published part whose source is allowed.
 *
 *   PARTS_E2E_BASE=http://localhost:3000 \
 *   PARTS_BLOCKED_SLUG=fixture-blocked-source-part \
 *   PARTS_ALLOWED_SLUG=ngk-ngk-b6hs-ngk-4510 \
 *   node --test apps/web/tests/parts-rendered-source-gate.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

const BASE = process.env.PARTS_E2E_BASE;
const BLOCKED = process.env.PARTS_BLOCKED_SLUG ?? 'fixture-blocked-source-part';
const ALLOWED = process.env.PARTS_ALLOWED_SLUG ?? 'ngk-ngk-b6hs-ngk-4510';
const skip = BASE ? false : 'PARTS_E2E_BASE is not set: no rendered page to read';

const get = async (path) => {
  const res = await fetch(`${BASE}${path}`);
  assert.equal(res.status, 200, `${path} answered ${res.status}`);
  return res.text();
};

for (const locale of ['en', 'ar']) {
  test(
    `${locale}: a blocked source leaves no name, link or printed page in the DOM`,
    { skip },
    async () => {
      const html = await get(`/${locale}/parts/${BLOCKED}`);
      /* The fixture names itself in its own words, links to fixture.test and prints the
       page it was read from. None of the three may reach the DOM. */
      assert.ok(!/Fixture preview catalogue/i.test(html), 'the blocked source name is in the DOM');
      assert.ok(!/fixture\.test/i.test(html), 'the blocked source link is in the DOM');
      assert.ok(!/page 5\b/i.test(html), 'the printed page number is in the DOM');
      assert.ok(!/About this part|عن هذا البند/.test(html), 'the description section is drawn');
      assert.ok(/not shown|مش معروض/.test(html), 'the source row does not say it is withheld');
    },
  );

  test(`${locale}: an allowed source keeps its name and its description`, { skip }, async () => {
    const html = await get(`/${locale}/parts/${ALLOWED}`);
    /* The name reaches the DOM with its ampersand escaped, so the check accepts both. */
    assert.ok(
      /NGK Spark Plug &(?:amp;)? Glow Plug Catalogue/.test(html),
      'the allowed source name is missing',
    );
    assert.ok(/About this part|عن هذا البند/.test(html), 'the description section is missing');
  });
}
