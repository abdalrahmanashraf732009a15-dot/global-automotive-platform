/**
 * The 3D catalogue page draws the data, not a list (order 097, section 10).
 *
 * The page's grid, its counts and its per-card LOD line all come from the two
 * manifests that already exist: the published catalogue and the asset manifest the
 * studio viewer loads. These tests pin the two things that used to be hand-written
 * and wrong - the number of cards (a floor of 60 while the gate published 15) and
 * the claim that every model has three LOD tiers whatever the files say - and the
 * one thing that must never regress: a model the gate rejects is not a card.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/catalogue-state.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  catalogueCard,
  catalogueCards,
  catalogueSummary,
  displayGeneration,
  studioModelIds,
} from '../src/lib/catalogue.ts';

const catalogue = JSON.parse(
  readFileSync(new URL('../src/data/catalogue-3d.json', import.meta.url), 'utf8'),
) as {
  assets: { id: string; kind?: string; generation?: string; lods?: { file?: string }[] }[];
  publishSet?: { published?: number; excluded?: number; flat?: number };
};

const published = catalogue.assets.filter((a) => (a.kind ?? 'vehicle') === 'vehicle');

test('one card per published model, and no other', () => {
  const cards = catalogueCards();
  assert.equal(cards.length, published.length);
  assert.deepEqual(
    cards.map((c) => c.id),
    published.map((a) => a.id),
  );
});

test('the summary is the manifest’s own numbers', () => {
  const summary = catalogueSummary();
  assert.equal(summary.cards, published.length);
  assert.equal(summary.published, catalogue.publishSet?.published ?? published.length);
  assert.equal(summary.excluded, catalogue.publishSet?.excluded ?? 0);
  assert.equal(summary.flat, catalogue.publishSet?.flat ?? 0);
  /* The page promises only what the manifest records. A published row that the
     publish set does not count is a data bug, and this is where it shows up. */
  assert.equal(summary.cards, summary.published);
});

test('every card names a model the studio viewer can open', () => {
  const ids = new Set(studioModelIds());
  for (const card of catalogueCards()) {
    assert.equal(card.loadable, ids.has(card.id), `${card.id} loadable flag`);
    assert.equal(card.state, card.loadable ? 'ready' : 'unloadable');
  }
  assert.equal(catalogueSummary().unloadable, 0);
});

test('the LOD line is counted from the files, not asserted', () => {
  for (const card of catalogueCards()) {
    const asset = published.find((a) => a.id === card.id);
    assert.equal(card.lodTiers, (asset?.lods ?? []).filter((l) => l.file).length);
    assert.ok(card.lodTiers > 0, `${card.id} has no LOD`);
  }
  const { lodTiers } = catalogueSummary();
  assert.ok(lodTiers.min > 0 && lodTiers.max >= lodTiers.min);
});

test('a provenance token is not printed as a generation', () => {
  for (const token of ['new', 'old', 'single', 'verified-2025', 'verified-2019', 'EA211']) {
    assert.equal(displayGeneration(token), null, token);
  }
  /* A real generation still prints: the guard is for status tokens, not for codes. */
  assert.equal(displayGeneration('LP560'), 'LP560');
  assert.equal(displayGeneration('B8.5'), 'B8.5');
  assert.equal(displayGeneration('T1'), 'T1');
});

test('an id the catalogue does not publish resolves to nothing', () => {
  assert.equal(catalogueCard('not-a-model'), undefined);
  assert.equal(catalogueCard(undefined), undefined);
  const first = catalogueCards()[0];
  assert.equal(catalogueCard(first.id)?.id, first.id);
});
