/**
 * Submit/close guards on the parts forms and the compare picker's cap
 * notice (batch6): a second submit cannot start while one is in flight or
 * after an offer was created, the report form cannot be closed mid-send,
 * an empty part-type list is an honest state instead of a doomed form,
 * and a capped catalogue list says how much of it the picker holds.
 *
 * These are source guards, like api-unavailable.test.ts: the behaviours
 * live in client components with no DOM harness in the unit suite, so the
 * test holds the wiring that implements them.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/form-submit-guards.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('sell-a-part submit is locked synchronously, not only by disabled buttons', () => {
  const form = read('../src/components/SellPartForm.tsx');
  assert.match(form, /const submittingRef = useRef\(false\)/);
  assert.match(form, /if \(submittingRef\.current \|\| done \|\| photoBusy !== null\) return;/);
  assert.match(form, /submittingRef\.current = true;/);
  /* Released only when no offer was created; a created offer stays locked. */
  assert.match(form, /if \(!submittedRef\.current\) submittingRef\.current = false;/);
  assert.match(form, /submittedRef\.current = true;/);
});

test('sell-a-part with no part types is an honest empty state', () => {
  const form = read('../src/components/SellPartForm.tsx');
  const page = read('../src/app/[locale]/parts/sell/page.tsx');
  assert.match(form, /if \(!types\.length\)/);
  assert.match(page, /if \(!types\.length\)/);
  assert.match(page, /noPartTypesBody/);
});

test('offer report cannot be closed or edited while sending', () => {
  const button = read('../src/components/OfferReportButton.tsx');
  /* Toggle, cancel, category and reason all lock on busy. */
  assert.equal((button.match(/disabled=\{busy\}/g) ?? []).length, 4);
  assert.match(button, /if \(busy\) return;/);
});

test('compare picker announces a capped catalogue instead of omitting silently', () => {
  const page = read('../src/app/[locale]/cars/compare/page.tsx');
  const catalog = read('../src/lib/catalog.ts');
  const api = read('../src/lib/api.ts');
  assert.match(api, /export const LIST_ALL_VEHICLES_CAP = 1000;/);
  assert.match(catalog, /capped: total > items\.length/);
  assert.match(page, /catalogue\.capped \? \(/);
  assert.match(page, /t\('pickerCapped', \{ shown: vehicles\.length, total: catalogue\.total \}\)/);
});

test('workshops filters live in the address and unknown values surface', () => {
  const browser = read('../src/components/WorkshopsBrowser.tsx');
  assert.match(browser, /window\.history\.pushState/);
  assert.match(browser, /window\.history\.replaceState/);
  assert.match(browser, /addEventListener\('popstate'/);
  assert.match(browser, /if \(invalid\.length\) return \[\];/);
  assert.match(browser, /role="alert"/);
});

test('sell-a-part probes the session before collecting a doomed form', () => {
  const form = read('../src/components/SellPartForm.tsx');
  assert.match(form, /fetch\('\/api\/part-offers\/my-offers'\)/);
  assert.match(form, /res\.status === 401 \? 'signed-out'/);
  assert.match(form, /sign-in\?next=\/\$\{locale\}\/parts\/sell/);
  /* A session ending mid-fill keeps the typed data and names itself. */
  assert.match(form, /dealer\.status === 401\) throw new Error\('session-expired'\)/);
  assert.match(form, /sellSessionExpired/);
});

test('sell-a-part year errors are visible and return to their step', () => {
  const form = read('../src/components/SellPartForm.tsx');
  assert.match(form, /setApiError\(t\('offerErrors\.yearRange'\)\);\s+setState\('error'\);/);
  assert.match(form, /if \(step !== target\) \{\s+setStep\(target\);/);
});

test('the car filter discloses that unreviewed fitment cannot match it', () => {
  const page = read('../src/app/[locale]/parts/page.tsx');
  assert.match(page, /carFilterTrustNote/);
  assert.match(page, /noOffersCarFilter/);
});

test('services closes with the workshops surface, footer link included', () => {
  const page = read('../src/app/[locale]/services/page.tsx');
  const footer = read('../src/components/SiteFooter.tsx');
  assert.match(page, /if \(!FEATURES\.WORKSHOPS\) notFound\(\);/);
  assert.match(footer, /FEATURES\.WORKSHOPS \? \([\s\S]*?\/services/);
});
