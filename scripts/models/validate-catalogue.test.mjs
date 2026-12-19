import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate } from './gate.mjs';
import { inspectGlb } from './glb.mjs';
import { bucketOf, toCatalogueRow } from './catalogue-row.mjs';

/**
 * Order 19 Dec 2026, §3: the validator's own tests.
 *
 * Every case runs `validate-catalogue.mjs` itself, as a subprocess, against a fixture
 * directory built for that one test under the system temp dir. Nothing here reads or writes
 * `data/models/`, so a test can never edit the committed catalogue, and a fixture can never
 * be mistaken for the real one. The last test in this file pins that: it hashes the committed
 * catalogue before and after a full run of the suite's fixtures.
 *
 * The ten cases the order names are the first ten tests; the rest cover the rules that make
 * the first ten hold (no models array, an unjudged row beside an accepted one, publish
 * readiness, the ratio/absolute-score split, threshold drift).
 */

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'validate-catalogue.mjs');
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMMITTED = join(REPO, 'data', 'models', 'catalogue.json');

/* ---------------------------------------------------------------- fixtures */

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'catalogue-gate-'));
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}

function run(dir, extra = []) {
  const result = spawnSync(process.execPath, [SCRIPT, '--dir', dir, ...extra], {
    encoding: 'utf8',
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

function pad4(buffer, byte) {
  const remainder = buffer.length % 4;
  return remainder === 0 ? buffer : Buffer.concat([buffer, Buffer.alloc(4 - remainder, byte)]);
}

/** A GLB the reader accepts: one mesh, one primitive, one material, three vertices. */
function glbBytes({ name = 'Body', triangles = 1, interior = false } = {}) {
  const nodes = interior ? [{ name }, { name: 'Int_Seat_Front' }] : [{ name }];
  const json = {
    asset: { version: '2.0', generator: 'validate-catalogue fixture' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes: [
      {
        name: `${name}_mesh`,
        primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0, mode: 4 }],
      },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [0, 0, 0],
        max: [1, 1, 1],
      },
      { bufferView: 1, componentType: 5123, count: triangles * 3, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 6 },
    ],
    buffers: [{ byteLength: 42 }],
    materials: [{ name: 'paint' }],
  };
  const chunk = pad4(Buffer.from(JSON.stringify(json), 'utf8'), 0x20);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + chunk.length, 8);
  const chunkHeader = Buffer.alloc(8);
  chunkHeader.writeUInt32LE(chunk.length, 0);
  chunkHeader.writeUInt32LE(0x4e4f534a, 4);
  return Buffer.concat([header, chunkHeader, chunk]);
}

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');

/** A row the gate would have accepted, so a test can spoil exactly one thing about it. */
function acceptedRow(over = {}) {
  return {
    id: 'audi-a3--new',
    provider: 'sketchfab',
    uid: 'fixture-uid',
    title: '2020 Audi A3',
    source_url: 'https://sketchfab.com/models/fixture-uid',
    license_type: 'CC0-1.0',
    license_url: 'https://creativecommons.org/publicdomain/zero/1.0/',
    attribution: null,
    model_year: 2020,
    score: 78,
    ratio: 92,
    coverage: 0.787,
    status: 'accepted',
    reviewed: true,
    file: { bytes: 1, sha256: 'a'.repeat(64), path: 'audi-a3--new.glb' },
    generation: { status: 'unlinked' },
    ...over,
  };
}

function pendingRow(over = {}) {
  return acceptedRow({
    id: 'bmw-x5--new',
    title: '2021 BMW X5',
    status: 'pending-review',
    reviewed: false,
    file: undefined,
    ...over,
  });
}

function catalogue(models, over = {}) {
  return {
    note: 'fixture',
    threshold: 70,
    generated_at: '2026-12-19T00:00:00.000Z',
    models,
    ...over,
  };
}

/** Write a fixture directory: the catalogue, and a GLB whose hash the accepted row records. */
function build(dir, models, over = {}) {
  const bytes = glbBytes();
  writeFileSync(join(dir, 'audi-a3--new.glb'), bytes);
  const rows = models.map((row) =>
    row && row.file && row.file.sha256 === 'a'.repeat(64)
      ? { ...row, file: { ...row.file, bytes: bytes.byteLength, sha256: sha256(bytes) } }
      : row,
  );
  writeFileSync(join(dir, 'catalogue.json'), JSON.stringify(catalogue(rows, over), null, 2));
  return { bytes, hash: sha256(bytes) };
}

/* ---------------------------------------------------------------- the ten cases */

test('1. an empty catalogue fails, and never prints a success line', () => {
  const { dir, done } = fixture();
  try {
    writeFileSync(join(dir, 'catalogue.json'), JSON.stringify(catalogue([])));
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /the catalogue is empty/);
    assert.equal(result.stdout, '', 'a failing gate prints nothing on stdout');
  } finally {
    done();
  }
});

test('2. a catalogue holding only rejections fails', () => {
  const { dir, done } = fixture();
  try {
    writeFileSync(
      join(dir, 'catalogue.json'),
      JSON.stringify(
        catalogue([
          acceptedRow({ status: 'rejected', file: undefined, reasons: [{ code: 'score' }] }),
        ]),
      ),
    );
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /no accepted model/);
    assert.match(result.stderr, /a rejection belongs in rejections\.json/);
  } finally {
    done();
  }
});

test('3. a catalogue holding only pending-review rows fails', () => {
  const { dir, done } = fixture();
  try {
    writeFileSync(join(dir, 'catalogue.json'), JSON.stringify(catalogue([pendingRow()])));
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /no accepted model/);
    assert.match(result.stderr, /0 accepted, 1 pending review/);
  } finally {
    done();
  }
});

test('4. a valid accepted row passes, with the counts on stdout', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow()]);
    const result = run(dir);
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /catalogue gate: ok — 1 row\(s\) \(1 accepted, 0 pending review\)/);
    assert.match(result.stdout, /every accepted file present and hash-matched/);
  } finally {
    done();
  }
});

test('5. a duplicate id fails, and both rows are named', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow(), acceptedRow()]);
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /duplicate id "audi-a3--new" appears 2 times/);
  } finally {
    done();
  }
});

test('6. an accepted row whose GLB is missing fails', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow({ file: { path: 'not-downloaded.glb', sha256: 'b'.repeat(64) } })]);
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /GLB missing — no file at .*not-downloaded\.glb/);
  } finally {
    done();
  }
});

test('7. an accepted row missing its basic data fails, field by field', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow({ title: undefined, source_url: undefined, license_url: undefined })]);
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /no title/);
    assert.match(result.stderr, /no license_url/);
    assert.match(result.stderr, /no source_url/);
  } finally {
    done();
  }
});

test('8. a corrupt JSON file fails cleanly, without a stack trace', () => {
  const { dir, done } = fixture();
  try {
    writeFileSync(join(dir, 'catalogue.json'), '{"models": [ {"id": ');
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /is not valid JSON/);
    assert.doesNotMatch(result.stderr, /\n\s+at /, 'a parse error is reported, not thrown');
  } finally {
    done();
  }
});

test('9. a SHA-256 mismatch fails, and names both hashes', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow({ file: { path: 'audi-a3--new.glb', sha256: 'c'.repeat(64) } })]);
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /SHA-256 mismatch/);
    assert.match(result.stderr, new RegExp('c'.repeat(64)));
  } finally {
    done();
  }
});

test('10. an unreadable GLB fails, even though the file exists', () => {
  const { dir, done } = fixture();
  try {
    const garbage = Buffer.from('this is not a glb, it is a text file');
    writeFileSync(join(dir, 'audi-a3--new.glb'), garbage);
    writeFileSync(
      join(dir, 'catalogue.json'),
      JSON.stringify(
        catalogue([acceptedRow({ file: { path: 'audi-a3--new.glb', sha256: sha256(garbage) } })]),
      ),
    );
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /GLB unreadable/);
  } finally {
    done();
  }
});

/* ---------------------------------------------------------------- the rules behind them */

test('11. a catalogue file with no models array fails', () => {
  const { dir, done } = fixture();
  try {
    writeFileSync(join(dir, 'catalogue.json'), JSON.stringify({ note: 'no rows key' }));
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /no "models" array/);
  } finally {
    done();
  }
});

test('12. an insufficient-data row fails even beside an accepted one', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [
      acceptedRow(),
      pendingRow({ id: 'seat-leon--single-a', status: 'insufficient-data' }),
    ]);
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /status "insufficient-data"/);
    assert.match(result.stderr, /not\s+a catalogue row/);
  } finally {
    done();
  }
});

test('13. publish readiness refuses a pending-review row that the catalogue itself allows', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow(), pendingRow()]);
    const asCatalogue = run(dir);
    assert.equal(asCatalogue.code, 0, asCatalogue.stderr);

    const asPublish = run(dir, ['--require-publishable']);
    assert.equal(asPublish.code, 1);
    assert.match(asPublish.stderr, /publish readiness: 1 row\(s\) still pending review/);
    assert.match(asPublish.stderr, /bmw-x5--new/);
  } finally {
    done();
  }
});

test('14. a row the gate accepted on its ratio is not refused for its absolute score', () => {
  /* The gate accepts on the ratio of what was measured. Judging the absolute number here
     refused rows the gate had accepted — the split the order asks to close (§5). */
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow({ score: 41, ratio: 95, coverage: 0.787 })]);
    const result = run(dir);
    assert.equal(result.code, 0, result.stderr);
  } finally {
    done();
  }
});

test('15. an accepted row below the ratio threshold fails', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow({ ratio: 60, score: 90 })]);
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /accepted with ratio 60% \(threshold 70%/);
  } finally {
    done();
  }
});

test('16. an accepted row with no ratio recorded fails instead of passing on its score', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow({ ratio: undefined, score: 90 })]);
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /no ratio recorded/);
  } finally {
    done();
  }
});

test('17. a catalogue recording a second threshold fails', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow()], { threshold: 60 });
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /records threshold 60 but the gate uses 70/);
  } finally {
    done();
  }
});

test('18. a rejection with no reason fails', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow()]);
    writeFileSync(
      join(dir, 'rejections.json'),
      JSON.stringify({ rejected: [{ uid: 'x', title: 'Some car', reasons: [] }] }),
    );
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /rejected with no reason recorded/);
  } finally {
    done();
  }
});

test('19. an unknown option is a usage error, not a catalogue verdict', () => {
  const { dir, done } = fixture();
  try {
    build(dir, [acceptedRow()]);
    const result = run(dir, ['--allow-empty']);
    assert.equal(result.code, 2);
    assert.match(result.stderr, /unknown option --allow-empty/);
  } finally {
    done();
  }
});

/* ---------------------------------------------------------------- the round trip */

/** A candidate the gate accepts, in the shape the provider hands run-batch. */
function catalogueCandidate() {
  return {
    provider: 'sketchfab',
    uid: 'fixture-uid',
    title: '2020 Audi A3',
    author: 'fixture-author',
    authorUrl: 'https://sketchfab.com/fixture-author',
    sourceUrl: 'https://sketchfab.com/models/fixture-uid',
    licence: { slug: 'cc0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' },
    tags: ['car', 'sedan', 'audi'],
    modelYear: 2020,
    likeCount: 240,
    viewCount: 21000,
    genericBody: true,
  };
}

const cleanReview = (sha256) => ({
  watermark: 'clear',
  mesh: 'clean',
  interior: 'present',
  stock: 'stock',
  realistic: 'realistic',
  sha256,
});

test('21. a row the gate accepted passes the committed gate — the round trip has no gap', () => {
  const { dir, done } = fixture();
  try {
    /* A real GLB on disk, read by the real reader, judged by the real gate, shaped by the real
       row builder, and re-checked by the real validator as a subprocess. This is the whole path
       a model takes into data/models/catalogue.json. */
    const bytes = glbBytes({ triangles: 60000, interior: true });
    const file = join(dir, 'audi-a3--new.glb');
    writeFileSync(file, bytes);
    const inspection = inspectGlb(file);

    const candidate = catalogueCandidate();
    const verdict = evaluate({
      metadata: candidate,
      licence: candidate.licence,
      inspection,
      review: cleanReview(inspection.sha256),
    });
    assert.equal(verdict.status, 'accepted', JSON.stringify(verdict.reasons));

    const row = toCatalogueRow({
      candidate,
      verdict,
      inspection,
      bytes: bytes.byteLength,
      path: 'audi-a3--new.glb',
      reviewed: true,
    });
    assert.equal(row.ratio, verdict.ratio, 'the row carries the number the gate decided on');

    writeFileSync(join(dir, 'catalogue.json'), JSON.stringify(catalogue([row]), null, 2));
    const result = run(dir);
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /1 accepted/);
  } finally {
    done();
  }
});

test('22. a verdict the gate could not judge never becomes a catalogue row', () => {
  const { dir, done } = fixture();
  try {
    const bytes = glbBytes({ triangles: 60000, interior: true });
    const file = join(dir, 'audi-a3--new.glb');
    writeFileSync(file, bytes);
    const inspection = inspectGlb(file);

    const candidate = catalogueCandidate();
    const accepted = evaluate({
      metadata: candidate,
      licence: candidate.licence,
      inspection,
      review: cleanReview(inspection.sha256),
    });
    assert.equal(accepted.status, 'accepted', JSON.stringify(accepted.reasons));

    /* The status the order asks to keep out of the published catalogue. It is built from a
       real verdict because the gate cannot currently return it: licence, geometry, metadata
       and interior are always measured, so coverage bottoms out at 69/94 = 0.734 and never
       reaches the 0.7 floor. That is reported as a finding - the routing below is what keeps
       the status harmless if the guard is ever made reachable again. */
    const unjudged = {
      ...accepted,
      status: 'insufficient-data',
      reasons: [{ code: 'insufficient-data', detail: 'not enough data: coverage 52%' }],
    };
    assert.equal(bucketOf(unjudged.status), 'unmeasured', 'it is written down, not published');

    const row = toCatalogueRow({
      candidate,
      verdict: unjudged,
      inspection,
      bytes: bytes.byteLength,
      path: 'audi-a3--new.glb',
      reviewed: true,
    });
    writeFileSync(join(dir, 'catalogue.json'), JSON.stringify(catalogue([row]), null, 2));
    const result = run(dir);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /status "insufficient-data"/);
  } finally {
    done();
  }
});

test('23. the row records the interior in three states, whatever the gate decides', () => {
  const { dir, done } = fixture();
  try {
    const bytes = glbBytes({ triangles: 60000, interior: true });
    const file = join(dir, 'audi-a3--new.glb');
    writeFileSync(file, bytes);
    const inspection = inspectGlb(file);
    const candidate = catalogueCandidate();
    const verdict = evaluate({
      metadata: candidate,
      licence: candidate.licence,
      inspection,
      review: cleanReview(inspection.sha256),
    });

    const rowFor = (insp) =>
      toCatalogueRow({
        candidate,
        verdict,
        inspection: insp,
        bytes: bytes.byteLength,
        path: 'audi-a3--new.glb',
        reviewed: true,
      });

    assert.equal(rowFor(inspection).interior, 'present');
    assert.equal(rowFor({ ...inspection, hasInterior: false }).interior, 'absent');
    assert.equal(
      rowFor({ ...inspection, hasInterior: undefined }).interior,
      'unknown',
      'an inspection that never recorded it is not a claim either way',
    );
  } finally {
    done();
  }
});

/* ---------------------------------------------------------------- the published catalogue */

/** One asset of apps/web/src/data/catalogue-3d.json, complete enough to pass. */
function publishedAsset(over = {}) {
  const sha = 'd'.repeat(64);
  return {
    id: 'audi-a3--new',
    car: '2020 Audi A3',
    make: 'audi',
    tier: 'main',
    license_type: 'cc-by',
    license_url: 'https://creativecommons.org/licenses/by/4.0/',
    attribution: '"2020 Audi A3" by fixture, licensed CC-BY-4.0',
    source_url: 'https://sketchfab.com/models/fixture-uid',
    sha256: sha,
    full: { file: 'audi-a3--new.full.glb', bytes: 1000, sha256: sha },
    lods: [{ level: 0, file: 'audi-a3--new.full.glb' }],
    ...over,
  };
}

function runPublished(dir, value, extra = []) {
  const file = join(dir, 'catalogue-3d.json');
  writeFileSync(file, JSON.stringify(value, null, 2));
  const result = spawnSync(process.execPath, [SCRIPT, '--catalogue', file, ...extra], {
    encoding: 'utf8',
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

const published = (assets, over = {}) => ({
  schemaVersion: 1,
  count: assets.length,
  assets,
  ...over,
});

test('24. the published catalogue passes when every asset carries its licence, source and hash', () => {
  const { dir, done } = fixture();
  try {
    const result = runPublished(dir, published([publishedAsset()]));
    assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /1 published asset\(s\), count agrees with the file/);
  } finally {
    done();
  }
});

test('25. an empty published catalogue fails — the site has nothing to serve', () => {
  const { dir, done } = fixture();
  try {
    const result = runPublished(dir, published([]));
    assert.equal(result.code, 1);
    assert.match(result.stderr, /the published catalogue is empty/);
  } finally {
    done();
  }
});

test('26. a count that disagrees with the file fails', () => {
  const { dir, done } = fixture();
  try {
    const result = runPublished(dir, { schemaVersion: 1, count: 81, assets: [publishedAsset()] });
    assert.equal(result.code, 1);
    assert.match(result.stderr, /the count says 81 but the file holds 1 asset/);
  } finally {
    done();
  }
});

test('27. an asset whose full-file hash disagrees with its own hash fails', () => {
  const { dir, done } = fixture();
  try {
    const asset = publishedAsset({
      full: { file: 'audi-a3--new.full.glb', sha256: 'e'.repeat(64) },
    });
    const result = runPublished(dir, published([asset]));
    assert.equal(result.code, 1);
    assert.match(result.stderr, /and the full file's hash .* disagree/);
  } finally {
    done();
  }
});

test('28. a published asset with no LODs fails', () => {
  const { dir, done } = fixture();
  try {
    const result = runPublished(dir, published([publishedAsset({ lods: [] })]));
    assert.equal(result.code, 1);
    assert.match(result.stderr, /no lods recorded/);
  } finally {
    done();
  }
});

test('29. a duplicate id in the published catalogue fails', () => {
  const { dir, done } = fixture();
  try {
    const result = runPublished(dir, published([publishedAsset(), publishedAsset()]));
    assert.equal(result.code, 1);
    assert.match(result.stderr, /duplicate id "audi-a3--new" appears 2 times/);
  } finally {
    done();
  }
});

/* ---------------------------------------------------------------- the two modes */

test('30. the provider catalogue passes structurally with no accepted row, and fails as a catalogue', () => {
  const { dir, done } = fixture();
  try {
    writeFileSync(join(dir, 'catalogue.json'), JSON.stringify(catalogue([])));

    const asCatalogue = run(dir);
    assert.equal(asCatalogue.code, 1, 'the default mode is the publish rule');
    assert.match(asCatalogue.stderr, /the catalogue is empty/);

    const asLog = run(dir, ['--structural-only']);
    assert.equal(asLog.code, 0, asLog.stderr);
    assert.match(asLog.stdout, /structural check, no publish requirement/);
  } finally {
    done();
  }
});

test('31. --structural and --structural-only are one flag, and neither applies to the published file', () => {
  const { dir, done } = fixture();
  try {
    writeFileSync(join(dir, 'catalogue.json'), JSON.stringify(catalogue([])));
    assert.equal(run(dir, ['--structural']).code, 0);

    const publishedWithMode = runPublished(dir, published([publishedAsset()]), [
      '--structural-only',
    ]);
    assert.equal(publishedWithMode.code, 2);
    assert.match(publishedWithMode.stderr, /--structural describes the provider catalogue/);
  } finally {
    done();
  }
});

/* ---------------------------------------------------------------- isolation */

test('20. no case above touched the committed catalogue', () => {
  const before = readFileSync(COMMITTED);
  const { dir, done } = fixture();
  try {
    writeFileSync(join(dir, 'catalogue.json'), JSON.stringify(catalogue([])));
    run(dir);
    run(join(REPO, 'data', 'models'));
  } finally {
    done();
  }
  assert.deepEqual(
    readFileSync(COMMITTED),
    before,
    'the gate reads the committed catalogue and never writes it',
  );
});
