/**
 * The catalogue gate must fail the things it exists to catch (phase 01).
 *
 * Every case here runs the real script against a real directory on disk: a real
 * catalogue.json, a real rejections.json and a real GLB whose bytes are hashed. Nothing is
 * mocked, so a passing case is evidence that the committed gate accepts a catalogue like
 * the one in the tree, and every failing case is evidence that the failure it names is
 * the one that actually happens.
 *
 * The empty-catalogue case is the one the order is about: before phase 01 the gate
 * printed "ok — 0 row(s)" and exited 0, so the pipeline could announce a catalogue that
 * held nothing at all.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCRIPT = new URL('./validate-catalogue.mjs', import.meta.url).pathname;

/* --------------------------------------------------------------- a real GLB */

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;

/** A structurally valid GLB whose JSON chunk carries the mesh facts the gate reads. */
function makeGlb({
  triangles = 36000,
  meshes = 2,
  materials = 3,
  nodes = ['Body', 'Interior_Seats'],
} = {}) {
  const accessors = [];
  const meshList = [];
  const perMesh = Math.ceil(triangles / meshes);
  for (let i = 0; i < meshes; i += 1) {
    const positions = accessors.push({ count: perMesh * 3, type: 'VEC3', componentType: 5126 }) - 1;
    const indices = accessors.push({ count: perMesh * 3, type: 'SCALAR', componentType: 5125 }) - 1;
    meshList.push({
      name: `Car_${i}`,
      primitives: [
        {
          attributes: { POSITION: positions },
          indices,
          material: i % Math.max(1, materials),
          mode: 4,
        },
      ],
    });
  }
  const json = {
    asset: { version: '2.0', generator: 'phase-01 fixture' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes: nodes.map((name) => ({ name, mesh: 0 })),
    meshes: meshList,
    materials: Array.from({ length: materials }, (_, i) => ({ name: `Paint_${i}` })),
    accessors,
    buffers: [{ byteLength: 0 }],
  };
  const jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
  const padded = (jsonBytes.length + 3) & ~3;
  const jsonChunk = Buffer.alloc(padded, 0x20);
  jsonBytes.copy(jsonChunk);
  const total = 12 + 8 + padded;
  const buffer = Buffer.alloc(total);
  buffer.writeUInt32LE(GLB_MAGIC, 0);
  buffer.writeUInt32LE(2, 4);
  buffer.writeUInt32LE(total, 8);
  buffer.writeUInt32LE(padded, 12);
  buffer.writeUInt32LE(CHUNK_JSON, 16);
  jsonChunk.copy(buffer, 20);
  return buffer;
}

/* ------------------------------------------------------------- a workspace */

function workspace({ withFile = true, glb = makeGlb() } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'catalogue-gate-'));
  const modelsDir = join(dir, 'public', 'models', 'catalogue');
  mkdirSync(modelsDir, { recursive: true });
  const filePath = join(modelsDir, 'testuid.glb');
  if (withFile) writeFileSync(filePath, glb);
  const sha256 = createHash('sha256').update(glb).digest('hex');
  return { dir, filePath, sha256, bytes: glb.length, glb };
}

function row(ws, overrides = {}) {
  return {
    id: 'objaverse:testuid',
    provider: 'objaverse',
    uid: 'testuid',
    title: 'Generic Sedan',
    author: 'Test Author',
    author_url: 'https://sketchfab.com/testauthor',
    source_url: 'https://sketchfab.com/3d-models/generic-sedan-testuid',
    license_type: 'CC-BY-4.0',
    license_url: 'http://creativecommons.org/licenses/by/4.0/',
    attribution: 'This work is based on "Generic Sedan" by Test Author, CC-BY-4.0',
    model_year: null,
    tags: ['car', 'sedan'],
    score: 84,
    status: 'accepted',
    reasons: [],
    file: {
      path: ws.filePath,
      url: '/models/catalogue/testuid.glb',
      bytes: ws.bytes,
      sha256: ws.sha256,
      triangles: 36000,
      meshes: 2,
      materials: 3,
      has_interior: true,
    },
    generation: { status: 'unlinked' },
    reviewed: true,
    inspected_at: '2026-12-19T00:00:00.000Z',
    ...overrides,
  };
}

function write(ws, { models, rejected = [], reviews } = {}) {
  const catalogue = { threshold: 70, generated_at: '2026-12-19T00:00:00.000Z', models };
  writeFileSync(join(ws.dir, 'catalogue.json'), JSON.stringify(catalogue, null, 2));
  writeFileSync(join(ws.dir, 'rejections.json'), JSON.stringify({ rejected }, null, 2));
  const reviewMap = reviews ?? {
    [ws.sha256]: {
      watermark: 'clear',
      mesh: 'clean',
      interior: 'present',
      stock: 'stock',
      realistic: 'realistic',
      reviewedAt: '2026-12-19T00:00:00.000Z',
      reviewer: 'phase-01 evidence render',
    },
  };
  writeFileSync(join(ws.dir, 'reviews.json'), JSON.stringify({ reviews: reviewMap }, null, 2));
}

function run(ws) {
  const result = spawnSync(process.execPath, [SCRIPT, '--dir', ws.dir, '--json'], {
    encoding: 'utf8',
  });
  const body = result.stdout ? JSON.parse(result.stdout) : null;
  return { code: result.status, body, stdout: result.stdout, stderr: result.stderr };
}

function assertFailsWith(ws, needle) {
  const { code, body, stderr } = run(ws);
  assert.equal(code, 1, `expected exit 1, got ${code}. stderr: ${stderr}`);
  assert.equal(body?.ok, false);
  const text = [...(body?.problems ?? []), stderr].join('\n');
  assert.ok(text.includes(needle), `expected a problem mentioning "${needle}", got:\n${text}`);
  return body;
}

/* ------------------------------------------------------------------ cases */

test('an empty catalogue fails, and says it is empty', () => {
  const ws = workspace();
  write(ws, { models: [] });
  const body = assertFailsWith(ws, 'the catalogue is empty');
  assert.equal(body.accepted, 0);
});

test('a catalogue of only rejected rows fails: rejected is not a catalogue', () => {
  const ws = workspace();
  write(ws, {
    models: [],
    rejected: [
      {
        id: 'objaverse:bad1',
        uid: 'bad1',
        status: 'rejected',
        reasons: [{ code: 'licence', detail: 'CC BY-NC is not allowed' }],
      },
    ],
  });
  const body = assertFailsWith(ws, 'the catalogue is empty');
  assert.equal(body.rejected, 1);
});

test('a catalogue of only pending-review rows fails: pending is not ready', () => {
  const ws = workspace();
  write(ws, { models: [row(ws, { status: 'pending-review', reviewed: false })] });
  const body = assertFailsWith(ws, 'no row is ready');
  assert.equal(body.pending, 1);
  assert.equal(body.accepted, 0);
});

test('a valid accepted catalogue passes', () => {
  const ws = workspace();
  write(ws, { models: [row(ws)] });
  const { code, body, stderr } = run(ws);
  assert.equal(code, 0, stderr);
  assert.equal(body.ok, true);
  assert.equal(body.accepted, 1);
});

test('a required count the catalogue does not meet fails', () => {
  const ws = workspace();
  write(ws, { models: [row(ws)] });
  const path = join(ws.dir, 'catalogue.json');
  const catalogue = JSON.parse(readFileSync(path, 'utf8'));
  catalogue.required_models = 5;
  writeFileSync(path, JSON.stringify(catalogue, null, 2));
  assertFailsWith(ws, 'required_models 5');
});

test('an accepted row whose file is missing fails', () => {
  const ws = workspace({ withFile: false });
  write(ws, { models: [row(ws)] });
  assertFailsWith(ws, 'does not exist in the tree');
});

test('two rows with the same id fail', () => {
  const ws = workspace();
  write(ws, { models: [row(ws), row(ws, { title: 'Another Sedan' })] });
  assertFailsWith(ws, 'is already used by');
});

test('a row missing a required field fails', () => {
  const ws = workspace();
  write(ws, { models: [row(ws, { source_url: undefined })] });
  assertFailsWith(ws, 'missing required field "source_url"');
});

test('a file that is not a readable GLB fails', () => {
  const ws = workspace({ glb: Buffer.from('this is not a glb at all, not even close') });
  write(ws, { models: [row(ws)] });
  assertFailsWith(ws, 'cannot be read');
});

test('a sha256 that does not match the file fails', () => {
  const ws = workspace();
  const bad = 'f'.repeat(64);
  write(ws, { models: [row(ws, { file: { ...row(ws).file, sha256: bad } })] });
  assertFailsWith(ws, 'does not match the bytes');
});

test('the same file counted twice under two ids fails', () => {
  const ws = workspace();
  write(ws, {
    models: [
      row(ws),
      row(ws, { id: 'objaverse:testuid-2', uid: 'testuid-2', title: 'Same mesh, new name' }),
    ],
  });
  assertFailsWith(ws, 'the same model may not be counted twice');
});

test('a source_url that is not an https link fails', () => {
  const ws = workspace();
  write(ws, { models: [row(ws, { source_url: 'sketchfab.com/3d-models/x' })] });
  assertFailsWith(ws, 'is not an https link');
});

test('a catalogue row that is not an object fails', () => {
  const ws = workspace();
  write(ws, { models: ['a row that is just a string'] });
  assertFailsWith(ws, 'must be an object');
});

test('a licence the policy refuses fails', () => {
  const ws = workspace();
  write(ws, {
    models: [
      row(ws, {
        license_type: 'CC-BY-NC-4.0',
        license_url: 'http://creativecommons.org/licenses/by-nc/4.0/',
      }),
    ],
  });
  assertFailsWith(ws, 'licence refused');
});

test('a CC-BY row without attribution fails', () => {
  const ws = workspace();
  write(ws, { models: [row(ws, { attribution: null })] });
  assertFailsWith(ws, 'without attribution text');
});

test('an accepted row below the threshold fails', () => {
  const ws = workspace();
  write(ws, { models: [row(ws, { score: 41 })] });
  assertFailsWith(ws, 'accepted with score 41');
});

test('an accepted row with no recorded review fails', () => {
  const ws = workspace();
  write(ws, { models: [row(ws, { reviewed: false })] });
  assertFailsWith(ws, 'without a recorded visual review');
});

test('an accepted row whose review is not in reviews.json fails', () => {
  const ws = workspace();
  write(ws, { models: [row(ws)], reviews: {} });
  assertFailsWith(ws, 'no visual review is recorded for this file hash');
});

test('an accepted row with a generation mismatch fails', () => {
  const ws = workspace();
  write(ws, { models: [row(ws, { generation: { status: 'mismatch' } })] });
  assertFailsWith(ws, 'accepted with generation "mismatch"');
});

test('a rejection with no reason fails', () => {
  const ws = workspace();
  write(ws, {
    models: [row(ws)],
    rejected: [{ id: 'objaverse:bad2', uid: 'bad2', status: 'rejected', reasons: [] }],
  });
  assertFailsWith(ws, 'rejected with no reason recorded');
});

test('a mesh fact that drifted from the file fails', () => {
  const ws = workspace();
  write(ws, { models: [row(ws, { file: { ...row(ws).file, triangles: 999999 } })] });
  assertFailsWith(ws, 'file.triangles says 999999');
});

test('a rejected row sitting inside the catalogue fails', () => {
  const ws = workspace();
  write(ws, {
    models: [row(ws), row(ws, { id: 'objaverse:bad3', uid: 'bad3', status: 'rejected' })],
  });
  assertFailsWith(ws, 'belongs in rejections.json');
});
