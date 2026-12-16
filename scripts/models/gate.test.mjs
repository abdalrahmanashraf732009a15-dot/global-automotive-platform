// The 3D model gate's own tests (order 056, WP46).
//
// Every rule in the order gets a case that must fail and a case that must pass, because
// a gate that only ever says yes is worse than no gate: it labels junk as catalogue-grade.
// No network, no database, no browser — the pipeline's rules are pure functions.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectGlb } from './glb.mjs';
import { blockedBrand } from './brand.mjs';
import { licenceTypeAllowed, licenceVerdict } from './licence.mjs';
import { evaluate, generationWindow, meshDefects, SCORE_THRESHOLD } from './gate.mjs';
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

test('CC0 and CC-BY are the only licences that pass, and the refusal classes are refused', () => {
  assert.equal(licenceVerdict(CC0).ok, true);
  assert.equal(licenceVerdict(CC0).licenseType, 'CC0-1.0');
  assert.equal(licenceVerdict(CCBY).ok, true);
  assert.equal(licenceVerdict(CCBY).attributionRequired, true);

  for (const slug of ['by-sa', 'by-nc', 'by-nd', 'by-nc-sa', 'by-nc-nd']) {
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
  assert.equal(licenceTypeAllowed({ label: 'CC Attribution-ShareAlike' }), false);
  assert.equal(licenceTypeAllowed({ label: 'CC Attribution-NonCommercial' }), false);
  assert.equal(licenceTypeAllowed({ label: 'Standard' }), false);
});

test('a Mercedes model is refused by title, tag or description', () => {
  assert.equal(blockedBrand({ title: 'Mercedes Benz Car' }).blocked, true);
  assert.equal(blockedBrand({ title: 'Car', tags: ['mercedes-benz', 'sedan'] }).blocked, true);
  assert.equal(
    blockedBrand({ title: 'Car', description: 'based on a Mercedes 190E' }).blocked,
    true,
  );
  assert.equal(blockedBrand({ title: 'Mercedes-Maybach S-Class' }).blocked, true);
  assert.equal(blockedBrand({ title: 'Generic coupe', tags: ['car'] }).blocked, false);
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

  const noInterior = evaluate({
    metadata: metadata(),
    licence: CC0,
    inspection: inspection(),
    review: review({ interior: 'absent' }),
  });
  assert.equal(noInterior.status, 'rejected');
});

test('every hard rule rejects on its own', () => {
  const cases = [
    {
      name: 'licence',
      input: { licence: { slug: 'by-sa', url: 'http://creativecommons.org/licenses/by-sa/4.0/' } },
    },
    { name: 'brand', input: { metadata: metadata({ title: 'Mercedes 300SL' }) } },
    {
      name: 'interior',
      input: { inspection: inspection({ hasInterior: false, interiorNodes: [] }) },
    },
    { name: 'mesh', input: { inspection: inspection({ triangles: 0 }) } },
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
  assert.ok(good.score >= SCORE_THRESHOLD);

  const blockOut = scoreCandidate({
    licence: licenceVerdict(CC0),
    inspection: inspection({ triangles: 3000, hasInterior: false }),
    metadata: metadata(),
  });
  assert.ok(blockOut.score < SCORE_THRESHOLD, 'a 3k-triangle shell is not catalogue-grade');
});

test('the GLB reader reads a real file the repo already ships', () => {
  const facts = inspectGlb('apps/web/public/models/wheel-aero.glb');
  assert.equal(facts.ok, true, facts.error);
  assert.ok(facts.triangles > 0);
  assert.match(facts.sha256, /^[0-9a-f]{64}$/);
  assert.ok(facts.nodeNames.length > 0);
});
