/**
 * Search over the imported catalogue, over HTTP, against a running API.
 *
 * The API specs run on the five seeded vehicles, which is the right fixture for them and no
 * evidence at all about the importer's output. This script is the other half: it assumes
 * DATABASE_URL points at a database the importer filled from data/vehicles, calls the running
 * API over HTTP, and checks the four things the catalogue must do with real data in it.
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

// Owner decision 2026-12-08: DE and ME stay outside the launch even when asked for by name.
// The answer says so, holds no cars, and never substitutes another market's cars. Their rows
// (Audi A6, Audi Q5, Chevrolet Tahoe) stay in the database.
for (const code of ['DE', 'ME', 'KW']) {
  const r = await get(`/vehicles?market=${code}`);
  check(
    `market=${code} asked for by name is unavailable and returns no cars`,
    r.total === 0 && r.items.length === 0 && r.marketStatus === 'unavailable',
    `total ${r.total}, status ${r.marketStatus}`,
  );
}
const hiddenModels = await get(`/vehicles?q=${encodeURIComponent('Tahoe')}`);
check('an out-of-launch car is not found by search either', hiddenModels.total === 0);
// The launch markets partition the default catalogue: each one answers with its own cars only,
// no car appears under two markets, and together they are exactly the unfiltered list.
const everything = await get('/vehicles?take=1');
const seen = new Set();
let sum = 0;
let overlap = 0;
for (const code of ['EG', 'AE', 'SA']) {
  const r = await get(`/vehicles?market=${code}&take=100`);
  check(
    `market=${code} is available and holds cars`,
    r.marketStatus === 'available' && r.total > 0,
  );
  sum += r.total;
  for (const v of r.items) {
    if (seen.has(v.id)) overlap += 1;
    seen.add(v.id);
  }
}
check(
  'EG, AE and SA never share a car and add up to the default catalogue',
  overlap === 0 && sum === everything.total,
  `overlap ${overlap}, sum ${sum}, default ${everything.total}`,
);

if (failures.length) {
  console.error(`\nimported catalogue: ${failures.length} failed: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nimported catalogue: all checks passed');
