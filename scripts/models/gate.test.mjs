// The 3D model gate's own tests (order 056, WP46).
//
// Every rule in the order gets a case that must fail and a case that must pass, because
// a gate that only ever says yes is worse than no gate: it labels junk as catalogue-grade.
// No network, no database, no browser — the pipeline's rules are pure functions.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectGlb } from './glb.mjs';
import { BLOCKED_BRANDS, blockedBrand } from './brand.mjs';
import { licenceTypeAllowed, licenceVerdict } from './licence.mjs';
import {
  evaluate,
  generationWindow,
  meshDefects,
  realismVerdict,
  SCORE_THRESHOLD,
  stockVerdict,
} from './gate.mjs';
import { scoreCandidate } from './score.mjs';

const CC0 = {
  slug: 'cc0',
  label: 'CC0 Public Domain',
  url: 'http://creativecommons.org/publicdomain/zero/1.0/',
};
const CCBY = {
  slug: 'by',
  label: 'CC Attribution',
  url: 'http://creativecommons.org/licenses/by/4.0/',
};

function inspection(overrides = {}) {
  return {
    ok: true,
    sha256: 'a'.repeat(64),
    bytes: 5_000_000,
    triangles: 80_000,
    meshCount: 12,
    materialCount: 8,
    imageCount: 4,
    nodeNames: ['body', 'interior_seats', 'glass'],
    materialNames: ['paint', 'interior_vinyl'],
    imageNames: ['paint_basecolor'],
    hasInterior: true,
    interiorNodes: ['interior_seats'],
    watermarkHints: [],
    emptyPrimitives: 0,
    animations: 0,
    ...overrides,
  };
}

function review(overrides = {}) {
  return {
    sha256: 'a'.repeat(64),
    watermark: 'clear',
    mesh: 'clean',
    interior: 'present',
    stock: 'stock',
    realistic: 'realistic',
    reviewedAt: '2026-12-16T12:00:00Z',
    ...overrides,
  };
}

function metadata(overrides = {}) {
  return {
    title: 'Generic coupe 2019',
    author: 'someone',
    sourceUrl: 'https://sketchfab.com/3d-models/x',
    tags: ['car', 'coupe', 'interior'],
    modelYear: 2019,
    likeCount: 240,
    viewCount: 30000,
    staffPicked: false,
    genericBody: true,
    ...overrides,
  };
}

test('CC0, CC-BY and CC-BY-SA pass for 3D, and NC/ND are refused', () => {
  assert.equal(licenceVerdict(CC0).ok, true);
  assert.equal(licenceVerdict(CC0).licenseType, 'CC0-1.0');
  assert.equal(licenceVerdict(CCBY).ok, true);
  assert.equal(licenceVerdict(CCBY).attributionRequired, true);

  // Order 068 §4: ShareAlike is allowed for a model, and the credit is what pays for it.
  const bySa = licenceVerdict({
    slug: 'by-sa',
    url: 'http://creativecommons.org/licenses/by-sa/4.0/',
  });
  assert.equal(bySa.ok, true);
  assert.equal(bySa.licenseType, 'CC-BY-SA-4.0');
  assert.equal(bySa.attributionRequired, true);

  for (const slug of ['by-nc', 'by-nd', 'by-nc-sa', 'by-nc-nd']) {
    const verdict = licenceVerdict({ slug, url: 'http://creativecommons.org/licenses/by-sa/4.0/' });
    assert.equal(verdict.ok, false, `${slug} must be refused`);
    assert.match(verdict.reason, /refused|allow-list/);
  }
  assert.equal(licenceVerdict({ slug: 'editorial', url: 'https://example.test' }).ok, false);
  assert.equal(
    licenceVerdict({ slug: 'cc0', url: null }).ok,
    false,
    'a licence with no URL is no licence',
  );
  assert.equal(licenceVerdict({ slug: 'cc0', url: 'javascript:alert(1)' }).ok, false);
});

test('the cheap pre-download filter asks only the licence class', () => {
  assert.equal(licenceTypeAllowed({ label: 'CC0 Public Domain' }), true);
  assert.equal(licenceTypeAllowed({ label: 'CC Attribution' }), true);
  // Order 068 §4: ShareAlike is a class a 3D model may carry, because the credit travels with it.
  assert.equal(licenceTypeAllowed({ label: 'CC Attribution-ShareAlike' }), true);
  assert.equal(licenceTypeAllowed({ label: 'CC Attribution-NonCommercial' }), false);
  assert.equal(licenceTypeAllowed({ label: 'Standard' }), false);
});

test('a Mercedes model is no longer refused by brand (decision 064), and the rule is empty', () => {
  // Decision 064 (18 Dec 2026) lifted the brand block. The credit rule replaces it: the marque
  // and the author are published beside the model, which is what the viewer does for every model.
  assert.deepEqual(BLOCKED_BRANDS, []);
  assert.equal(blockedBrand({ title: 'Mercedes Benz Car' }).blocked, false);
  assert.equal(blockedBrand({ title: 'Car', tags: ['mercedes-benz', 'sedan'] }).blocked, false);
  assert.equal(
    blockedBrand({ title: 'Car', description: 'based on a Mercedes 190E' }).blocked,
    false,
  );
  // The other gates are untouched: the brand list is empty, the rules are not.
  const verdict = evaluate({
    metadata: metadata({ title: 'Mercedes 300SL', tags: ['car', 'bodykit'] }),
    licence: CC0,
    inspection: inspection(),
    review: review(),
  });
  assert.equal(verdict.status, 'rejected');
  assert.equal(
    verdict.reasons.some((r) => r.code === 'stock'),
    true,
  );
});

test('the five-year generation window', () => {
  assert.equal(generationWindow({ modelYear: 2019, targetYear: 2020 }).ok, true);
  assert.equal(generationWindow({ modelYear: 2015, targetYear: 2020 }).ok, true);
  assert.equal(generationWindow({ modelYear: 2014, targetYear: 2020 }).status, 'mismatch');
  assert.equal(generationWindow({ modelYear: null, targetYear: 2020 }).status, 'unverifiable');
  assert.equal(generationWindow({ modelYear: 2019, targetYear: null }).status, 'unlinked');
});

test('mesh defects are read from the file, not the listing', () => {
  assert.deepEqual(meshDefects(inspection()), []);
  assert.match(meshDefects(inspection({ triangles: 0 })).join(), /no triangles/);
  assert.match(meshDefects(inspection({ meshCount: 0 })).join(), /no meshes/);
  assert.match(meshDefects(inspection({ emptyPrimitives: 2 })).join(), /no position data/);
  assert.match(meshDefects(inspection({ triangles: 900000 })).join(), /real-time ceiling/);
  assert.match(meshDefects({ ok: false, error: 'not a GLB (bad magic)' }).join(), /bad magic/);
});

test('a complete, reviewed, licensed model is accepted', () => {
  const verdict = evaluate({
    metadata: metadata(),
    licence: CC0,
    inspection: inspection(),
    review: review(),
  });
  assert.equal(verdict.status, 'accepted');
  assert.deepEqual(verdict.reasons, []);
  assert.ok(verdict.score >= SCORE_THRESHOLD);
  assert.match(verdict.attribution, /CC0-1\.0/);
});

test('an unreviewed model is pending, never accepted', () => {
  const verdict = evaluate({ metadata: metadata(), licence: CC0, inspection: inspection() });
  assert.equal(verdict.status, 'pending-review');
  assert.deepEqual(
    verdict.reasons.map((r) => r.code),
    ['visual-review'],
  );
});

test('a review of a different file does not carry over', () => {
  const verdict = evaluate({
    metadata: metadata(),
    licence: CC0,
    inspection: inspection({ sha256: 'b'.repeat(64) }),
    review: review(),
  });
  assert.equal(verdict.status, 'pending-review');
  assert.match(verdict.reasons[0].detail, /different file/);
});

test('a review that records the car as modified is a rejection, not a question', () => {
  const verdict = evaluate({
    metadata: metadata(),
    licence: CC0,
    inspection: inspection(),
    review: review({ stock: 'modified' }),
  });
  assert.equal(verdict.status, 'rejected');
  assert.equal(
    verdict.reasons.some((r) => r.code === 'stock'),
    true,
  );
});

test('a review that records the mesh as a toy is a rejection', () => {
  const verdict = evaluate({
    metadata: metadata(),
    licence: CC0,
    inspection: inspection(),
    review: review({ realistic: 'toy' }),
  });
  assert.equal(verdict.status, 'rejected');
  assert.equal(
    verdict.reasons.some((r) => r.code === 'realism'),
    true,
  );
});

test('a review that does not record stock or realistic leaves the model pending, never accepted', () => {
  // This is the case that catches a gate that only describes the rule: a review with every
  // older field filled in and no stock/realistic judgement must not be able to accept a model.
  for (const missing of [{ stock: undefined }, { realistic: undefined }]) {
    const partial = review();
    if ('stock' in missing) delete partial.stock;
    if ('realistic' in missing) delete partial.realistic;
    const verdict = evaluate({
      metadata: metadata(),
      licence: CC0,
      inspection: inspection(),
      review: partial,
    });
    assert.equal(verdict.status, 'pending-review');
    assert.equal(
      verdict.reasons.some((r) => /stock not recorded|realistic not recorded/.test(r.detail)),
      true,
    );
    assert.equal(
      verdict.reasons.some((r) => r.code === 'stock' || r.code === 'realism'),
      false,
      'a missing record is not a judgement against the model',
    );
  }
});

test('a visual review that saw a watermark, a broken mesh or no interior blocks acceptance', () => {
  const watermarked = evaluate({
    metadata: metadata(),
    licence: CC0,
    inspection: inspection(),
    review: review({ watermark: 'present' }),
  });
  assert.equal(watermarked.status, 'rejected');

  const broken = evaluate({
    metadata: metadata(),
    licence: CC0,
    inspection: inspection(),
    review: review({ mesh: 'holes' }),
  });
  assert.equal(broken.status, 'rejected');

  /* Order 084, decision 2 made a missing interior a classification instead of a refusal.
     Order 19 Dec 2026, §5 refuses to adopt that change while no owner decision is on record,
     so the earlier rule stands: no interior, no acceptance. */
  const noInterior = evaluate({
    metadata: metadata(),
    licence: CC0,
    inspection: inspection(),
    review: review({ interior: 'absent' }),
  });
  assert.equal(noInterior.status, 'rejected');
  assert.ok(
    noInterior.reasons.some((r) => r.code === 'interior'),
    JSON.stringify(noInterior.reasons),
  );
  assert.equal(noInterior.studioTier, 'full', 'the tier follows the file, not the review');
});

test('the studio tier follows the file, and a listing cannot claim an interior', () => {
  const withInterior = evaluate({
    metadata: metadata(),
    licence: CC0,
    inspection: inspection({ hasInterior: true }),
    review: review(),
  });
  assert.equal(withInterior.studioTier, 'full');

  const shell = evaluate({
    metadata: metadata({ description: 'interior: present', tags: ['interior'] }),
    licence: CC0,
    inspection: inspection({ hasInterior: false, interiorNodes: [] }),
    review: review({ interior: 'present' }),
  });
  assert.equal(shell.studioTier, 'exterior', 'a row cannot claim an interior the file lacks');
  assert.equal(shell.breakdown.interior, 0, 'the missing interior earns nothing');
  assert.equal(shell.status, 'rejected', 'an exterior row is refused until the owner decides');
  assert.ok(
    shell.reasons.some((r) => r.code === 'interior'),
    JSON.stringify(shell.reasons),
  );
});

test('every hard rule rejects on its own', () => {
  const cases = [
    {
      name: 'licence',
      input: { licence: { slug: 'by-nc', url: 'http://creativecommons.org/licenses/by-nc/4.0/' } },
    },
    { name: 'mesh', input: { inspection: inspection({ triangles: 0 }) } },
    {
      name: 'interior',
      input: { inspection: inspection({ hasInterior: false, interiorNodes: [] }) },
    },
    { name: 'generation', input: { metadata: metadata({ modelYear: 1990 }), targetYear: 2020 } },
  ];
  for (const { name, input } of cases) {
    const verdict = evaluate({
      metadata: metadata(),
      licence: CC0,
      inspection: inspection(),
      review: review(),
      ...input,
    });
    assert.equal(verdict.status, 'rejected', `${name} must reject`);
    assert.ok(
      verdict.reasons.some((r) => r.code === name),
      `${name} must name itself in the reasons: ${JSON.stringify(verdict.reasons)}`,
    );
  }
});

test('with no catalogue row yet the generation window stays open, and the row says so', () => {
  const verdict = evaluate({
    metadata: metadata(),
    licence: CC0,
    inspection: inspection(),
    review: review(),
  });
  assert.equal(verdict.status, 'accepted');
  assert.equal(verdict.generation.status, 'unlinked');
  /* The window closes when the model is attached to a row: a 2019 model on a 2026 row
     is more than five years away and the same gate refuses it then. */
  const attached = evaluate({
    metadata: metadata(),
    licence: CC0,
    inspection: inspection(),
    review: review(),
    targetYear: 2026,
  });
  assert.equal(attached.status, 'rejected');
  assert.ok(attached.reasons.some((r) => r.code === 'generation'));
});

test('a model that was never downloaded cannot be accepted', () => {
  const verdict = evaluate({ metadata: metadata(), licence: CC0 });
  assert.equal(verdict.status, 'rejected');
  assert.ok(verdict.reasons.some((r) => r.code === 'unverified-file'));
});

test('the score is deterministic and rewards a CC0 model with an interior', () => {
  const good = scoreCandidate({
    licence: licenceVerdict(CC0),
    inspection: inspection(),
    metadata: metadata(),
  });
  const again = scoreCandidate({
    licence: licenceVerdict(CC0),
    inspection: inspection(),
    metadata: metadata(),
  });
  assert.deepEqual(good, again);
  assert.ok(good.ratio >= SCORE_THRESHOLD, `${good.ratio}% must clear the threshold`);

  const blockOut = scoreCandidate({
    licence: licenceVerdict(CC0),
    inspection: inspection({ triangles: 3000, hasInterior: false }),
    metadata: metadata(),
  });
  assert.ok(blockOut.ratio < SCORE_THRESHOLD, 'a 3k-triangle shell is not catalogue-grade');
});

test('the GLB reader reads a real file the repo already ships', () => {
  const facts = inspectGlb('apps/web/public/models/wheel-aero.glb');
  assert.equal(facts.ok, true, facts.error);
  assert.ok(facts.triangles > 0);
  assert.match(facts.sha256, /^[0-9a-f]{64}$/);
  assert.ok(facts.nodeNames.length > 0);
});

test('a widebody or body-kit listing is rejected before any review', () => {
  const out = evaluate({
    metadata: {
      title: 'BMW M4 Widebody Kit',
      author: 'x',
      sourceUrl: 'https://example.org/m4',
      tags: ['car'],
      likeCount: 500,
      viewCount: 50000,
      modelYear: 2018,
    },
    licence: CC0,
    inspection: inspection({ triangles: 120000 }),
    review: {
      watermark: 'none',
      mesh: 'clean',
      interior: 'present',
      reviewedAt: '2026-12-18T00:00:00Z',
      reviewer: 'r',
      sha256: 'a'.repeat(64),
    },
  });
  assert.equal(out.status, 'rejected');
  assert.ok(
    out.reasons.some((r) => r.code === 'stock'),
    'expected a stock rejection',
  );
});

test('a race car with a livery is rejected on stock, whatever it scores', () => {
  const out = evaluate({
    metadata: {
      title: '2024 Porsche 992 GT3 R',
      author: 'x',
      sourceUrl: 'https://example.org/gt3',
      tags: ['racecar', 'livery'],
      likeCount: 900,
      viewCount: 90000,
      modelYear: 2024,
    },
    licence: CC0,
    inspection: inspection({ triangles: 489304 }),
  });
  assert.equal(out.status, 'rejected');
  assert.ok(out.reasons.some((r) => r.code === 'stock'));
});

test('a 1:24 print mesh is rejected on realism, before the review', () => {
  const out = evaluate({
    metadata: {
      title: 'Renault 12 Toros 1:24',
      author: 'x',
      sourceUrl: 'https://example.org/r12',
      tags: ['3d print', 'stl'],
      likeCount: 300,
      viewCount: 40000,
      modelYear: 1989,
    },
    licence: CC0,
    inspection: inspection({ triangles: 73016 }),
  });
  assert.equal(out.status, 'rejected');
  assert.ok(out.reasons.some((r) => r.code === 'realism'));
});

test('a low-poly tag is rejected on realism', () => {
  const out = evaluate({
    metadata: {
      title: 'Generic hatchback',
      author: 'x',
      sourceUrl: 'https://example.org/h',
      tags: ['low poly'],
      likeCount: 100,
      viewCount: 20000,
      modelYear: 2015,
    },
    licence: CC0,
    inspection: inspection({ triangles: 9000 }),
  });
  assert.equal(out.status, 'rejected');
  assert.ok(out.reasons.some((r) => r.code === 'realism'));
});

test('a plain stock car is not touched by the two new gates', () => {
  const out = evaluate({
    metadata: {
      title: 'Toyota Corolla 2019',
      author: 'x',
      sourceUrl: 'https://example.org/c',
      tags: ['car', 'sedan'],
      likeCount: 400,
      viewCount: 60000,
      modelYear: 2019,
    },
    licence: CC0,
    inspection: inspection({ triangles: 120000 }),
    review: {
      watermark: 'none',
      mesh: 'clean',
      interior: 'present',
      reviewedAt: '2026-12-18T00:00:00Z',
      reviewer: 'r',
      sha256: 'a'.repeat(64),
    },
  });
  assert.ok(
    !out.reasons.some((r) => r.code === 'stock' || r.code === 'realism'),
    JSON.stringify(out.reasons),
  );
});

test('a factory fast variant is not a modification, but a race variant is', () => {
  const gt4 = stockVerdict(
    { title: '2020 Porsche 718 Cayman GT4', tags: [] },
    { ok: true, nodeNames: [], materialNames: [] },
  );
  assert.equal(gt4.ok, true, 'a GT4 is a factory road car, not a modification');
  const gt3r = stockVerdict(
    { title: '2024 Porsche 992 GT3 R', tags: [] },
    { ok: true, nodeNames: [], materialNames: [] },
  );
  assert.equal(gt3r.ok, false, 'a GT3 R is a race car');
  const clubsport = stockVerdict(
    { title: 'Porsche 718 GT4 RS Clubsport', tags: [] },
    { ok: true, nodeNames: [], materialNames: [] },
  );
  assert.equal(clubsport.ok, false, 'a Clubsport is a race car');
});

test('a lowpoly tag on a heavy mesh does not reject: the mesh outranks the tag', () => {
  const v = realismVerdict(
    { title: 'BMW 3 Series Low Poly', tags: ['low poly'] },
    { ok: true, triangles: 500000 },
  );
  assert.equal(v.ok, true, 'a 500k-triangle mesh is not a toy whatever its tag says');
});

test('a lowpoly tag on a light mesh rejects', () => {
  const v = realismVerdict(
    { title: 'BMW 3 Series Low Poly', tags: ['low poly'] },
    { ok: true, triangles: 12000 },
  );
  assert.equal(v.ok, false, 'a 12k-triangle mesh is a block-out');
});

test('a print or scale-model marker on a light mesh rejects, and on a heavy one does not', () => {
  const light = realismVerdict(
    { title: 'Renault 12 1:24', tags: ['3d print'] },
    { ok: true, triangles: 73016 },
  );
  assert.equal(light.ok, false);
  const heavy = realismVerdict(
    { title: 'Renault 12 1:24', tags: ['3d print'] },
    { ok: true, triangles: 180000 },
  );
  assert.equal(
    heavy.ok,
    true,
    'a heavy mesh is judged on itself, and still needs the visual review',
  );
});
