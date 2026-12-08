/**
 * Search over the imported catalogue, over HTTP, against a running API.
 *
 * The API specs run on the five seeded vehicles, which is the right fixture for them and no
 * evidence at all about the importer's output. This script is the other half: it assumes
 * DATABASE_URL points at a database the importer filled from data/vehicles, calls the running
 * API over HTTP, and checks the five things the catalogue must do with real data in it.
 *
 *   node tools/ci/check-imported-catalogue.mjs http://localhost:4000
 *
 * Exit code 1 on any failure, with the reason printed.
 */
const base = (process.argv[2] ?? 'http://localhost:4000').replace(/\/$/, '');
const failures = [];

const get = async (path) => {
  const res = await fetch(`${base}${path}`);
  if (!res.ok) throw new Error(`GET ${path} -> ${res.status} ${await res.text()}`);
  return res.json();
};

const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok   ${name}`);
  else {
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ''}`);
    failures.push(name);
  }
};

// 1. The Arabic name the manufacturer prints finds the car, with the catalogue imported.
// The parameter is `q`: that is what ListVehiclesDto declares for free text.
const arabic = await get(`/vehicles?q=${encodeURIComponent('كورولا')}`);
// The query is a substring of two printed names: كورولا is the Corolla, and كورولا كروس is the
// Corolla Cross, whose Arabic name contains it. Both are correct answers; a third model is not.
const arabicModels = [...new Set(arabic.items.map((v) => v.model))];
check(
  'an Arabic model name finds its cars',
  arabic.total >= 1 &&
    arabicModels.includes('Corolla') &&
    arabicModels.every((m) => m === 'Corolla' || m === 'Corolla Cross'),
  `total ${arabic.total}, models ${arabicModels.join(',')}`,
);

// 2. The same name as a shopper types it, without the hyphen the page prints. Nissan's
// Egyptian page titles the car إكس تريل while the Saudi and UAE pages print إكس-تريل and
// أكس-تريل, and a shopper does not reproduce the hyphen. The normalisation reads a hyphen as a
// space, so the three forms are one needle; if it stops doing that, this fails.
const spaced = await get(`/vehicles?q=${encodeURIComponent('إكس تريل')}`);
const spacedModels = [...new Set(spaced.items.map((v) => v.model))];
check(
  'a printed name typed without its hyphen still finds the car',
  spacedModels.includes('X-Trail'),
  `total ${spaced.total}, models ${spacedModels.join(',')}`,
);

// 3. A filter reaches a car that the first page does not show: filtering happens in the
// database over the whole catalogue, not over the page the browser already has.
const page1 = await get('/vehicles?take=5');
const onPage1 = new Set(page1.items.map((v) => v.id));
const makes = await get('/vehicles/brands');
let foundOffPage = null;
for (const brand of makes.brands) {
  const filtered = await get(`/vehicles?make=${encodeURIComponent(brand.slug)}&take=5`);
  const off = filtered.items.find((v) => !onPage1.has(v.id));
  if (off) {
    foundOffPage = { brand: brand.slug, item: off, total: filtered.total };
    break;
  }
}
check(
  'a filter finds a car that sits beyond the first page',
  Boolean(foundOffPage),
  foundOffPage
    ? `${foundOffPage.brand}: ${foundOffPage.item.model}, total ${foundOffPage.total}`
    : 'no brand had a car off page 1',
);

// 4. A search never crosses markets: the market-filtered answer is a subset of the unfiltered
// one, and the unfiltered one really does hold cars from other markets.
const allPatrol = await get(`/vehicles?q=patrol&take=100`);
const aePatrol = await get(`/vehicles?q=patrol&market=AE&take=100`);
const allIds = new Set(allPatrol.items.map((v) => v.id));
const aeIds = new Set(aePatrol.items.map((v) => v.id));
check(
  'the market filter narrows a search instead of mixing markets',
  aePatrol.total >= 1 &&
    aePatrol.total <= allPatrol.total &&
    [...aeIds].every((id) => allIds.has(id)) &&
    allIds.size > aeIds.size,
  `AE ${aePatrol.total} of ${allPatrol.total}`,
);

// 5. Arabic fuzzy search, through the search a shopper actually uses. The needle is a
// misspelling that is not a substring of any stored name (اكس ترييل against أكس-تريل), so
// only the pg_trgm path can answer it. On a database created with a C or POSIX ctype locale
// pg_trgm extracts no trigrams from Arabic at all, `%` is false for every Arabic pair, and
// this returns nothing while the exact form keeps working: the search degrades silently
// rather than failing. That is the failure this check exists for, and it is a database-locale
// failure, not a code one (docs/ops/database-locale.md). A query that matches no name at all
// is checked beside it, so "matches everything" cannot pass for fuzzy matching.
const printed = await get(`/vehicles?q=${encodeURIComponent('اكس-تريل')}&take=100`);
const misspelled = await get(`/vehicles?q=${encodeURIComponent('اكس ترييل')}&take=100`);
const unmatched = await get(`/vehicles?q=${encodeURIComponent('زززززز')}&take=100`);
const printedIds = new Set(printed.items.map((v) => v.id));
const misspelledModels = [...new Set(misspelled.items.map((v) => v.model))];
check(
  'a misspelt Arabic name finds the car through the fuzzy path, not the substring',
  printed.total >= 1 &&
    misspelled.total >= 1 &&
    misspelled.items.every((v) => printedIds.has(v.id)) &&
    misspelledModels.includes('X-Trail'),
  `printed ${printed.total}, misspelt ${misspelled.total}, models ${misspelledModels.join(',')}`,
);
check(
  'a query that matches no name returns nothing',
  unmatched.total === 0,
  `total ${unmatched.total}`,
);

if (failures.length) {
  console.error(`\nimported catalogue: ${failures.length} failed: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nimported catalogue: all checks passed');
