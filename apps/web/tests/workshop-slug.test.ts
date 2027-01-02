/**
 * Workshop detail-page ids: Arabic names keep their letters, the city is
 * canonicalised, collisions take a discriminator from the row itself
 * (never its position), and the ids the old slug minted stay resolvable.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/workshop-slug.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assignWorkshopIds,
  legacyWorkshopIds,
  slugifyWorkshopText,
  workshopIdAliases,
  type WorkshopSlugRow,
} from '../src/lib/workshop-slug.ts';

const row = (patch: Partial<WorkshopSlugRow>): WorkshopSlugRow => ({
  brand: 'Nissan',
  name_en: null,
  name_ar: null,
  city: null,
  district: null,
  street: null,
  phone: null,
  operator: null,
  postal_code: null,
  lat: null,
  lng: null,
  source_url: 'https://example.test/locator',
  extra: null,
  ...patch,
});

test('an Arabic-only name slugs with its letters and its canonical city', () => {
  assert.equal(slugifyWorkshopText('السبع أوتوموتيف'), 'السبع-أوتوموتيف');
  const [id] = assignWorkshopIds([row({ name_ar: 'الكرنك', city: 'قنا' })]);
  assert.equal(id, 'nissan-الكرنك-qena');
  /* The same place spelled as the locator also spells it slugs alike. */
  const [other] = assignWorkshopIds([row({ name_ar: 'الكرنك', city: 'Qene' })]);
  assert.equal(other, id);
  const [cairo] = assignWorkshopIds([row({ name_ar: 'السبع أوتوموتيف', city: 'القاهرة' })]);
  assert.equal(cairo, 'nissan-السبع-أوتوموتيف-cairo');
});

test('ids are unique and unchanged when the collection is reordered', () => {
  const rows = [
    row({ name_ar: 'الكرنك', city: 'قنا' }),
    row({ name_ar: 'السبع أوتوموتيف', city: 'القاهرة', street: 'شارع التسعين' }),
    row({ name_ar: 'السبع أوتوموتيف', city: 'داخلية', street: 'طريق المنصورة' }),
    /* Same brand, name and city: only the stated fields tell them apart. */
    row({ brand: 'Kia', name_en: 'El Rawas', city: 'Giza', district: 'Agoza', phone: '+201' }),
    row({ brand: 'Kia', name_en: 'El Rawas', city: 'Giza', district: 'Agoza', phone: '+202' }),
    row({ brand: 'Kia', name_en: 'El Rawas', city: 'Giza', district: 'Dokki', phone: '+203' }),
    row({ brand: 'MG', name_en: 'SMG', city: null }),
  ];
  const ids = assignWorkshopIds(rows);
  assert.equal(new Set(ids).size, ids.length);
  /* The colliding Kia rows carry a discriminator, not an ordinal. */
  const kia = ids.slice(3, 6);
  for (const id of kia) assert.match(id, /^kia-el-rawas-giza-[a-z0-9]{8}$/);

  const reversed = [...rows].reverse();
  const reversedIds = assignWorkshopIds(reversed);
  rows.forEach((r, i) => {
    assert.equal(reversedIds[reversed.indexOf(r)], ids[i], `row ${i} moved`);
  });
  const rotated = [...rows.slice(3), ...rows.slice(0, 3)];
  const rotatedIds = assignWorkshopIds(rotated);
  rows.forEach((r, i) => {
    assert.equal(rotatedIds[rotated.indexOf(r)], ids[i], `row ${i} moved`);
  });
});

test('a stated extra.slug is kept, and still discriminated on collision', () => {
  const rows = [
    row({ extra: { slug: 'stated-id' }, street: 'A' }),
    row({ extra: { slug: 'stated-id' }, street: 'B' }),
    row({ name_en: 'Other', city: 'Cairo' }),
  ];
  const ids = assignWorkshopIds(rows);
  assert.equal(new Set(ids).size, 3);
  assert.ok(ids[0].startsWith('stated-id-'));
  assert.ok(ids[1].startsWith('stated-id-'));
  assert.notEqual(ids[0], ids[1]);
});

test('the old ids stay as aliases to the same workshop', () => {
  const rows = [
    row({ name_ar: 'الكرنك', city: 'قنا' }),
    row({ name_ar: 'أوتو إيجيبت', city: 'القاهرة' }),
    row({ name_en: 'IFG', city: 'السويس' }),
    row({ brand: 'Toyota', name_en: 'Toyota Egypt', city: 'Cairo' }),
  ];
  const ids = assignWorkshopIds(rows);
  assert.deepEqual(legacyWorkshopIds(rows), [
    'nissan',
    'nissan-2',
    'nissan-ifg',
    'toyota-toyota-egypt-cairo',
  ]);
  const aliases = workshopIdAliases(rows, ids);
  assert.equal(aliases.get('nissan'), 'nissan-الكرنك-qena');
  assert.equal(aliases.get('nissan-2'), 'nissan-أوتو-إيجيبت-cairo');
  assert.equal(aliases.get('nissan-ifg'), 'nissan-ifg-suez');
  /* An unchanged id needs no alias. */
  assert.ok(!aliases.has('toyota-toyota-egypt-cairo'));
  /* No alias shadows a current id. */
  for (const legacy of aliases.keys()) assert.ok(!ids.includes(legacy), legacy);
});
