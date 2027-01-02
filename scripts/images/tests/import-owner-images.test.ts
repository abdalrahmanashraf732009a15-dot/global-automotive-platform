import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  indexRows,
  manifestRows,
  parseCsv,
  reportIsClean,
  validateManifest,
  viewTypeForAngle,
  webpDimensions,
  writeReportToDb,
  type DbClient,
  type FileFacts,
} from '../import-owner-images.js';

const HEADER = 'path,brand_slug,model_slug,generation_code,market_code,model_year,angle';
const INDEX = [
  'brand_slug,model_slug,generation_code,generation_id,production_year_id,market_code,model_year,start_year,end_year',
  'mazda,3,BP,gen-1,py-1,EG,2024,2019,',
  'mazda,3,BP,gen-1,py-2,EG,2025,2019,',
].join('\n');

function facts(map: Record<string, Partial<FileFacts>>) {
  return (rel: string): FileFacts => ({
    exists: rel in map,
    width: 2048,
    height: 1152,
    byteSize: 1000,
    sha256: `hash-${rel}`,
    ...map[rel],
  });
}

function validate(csv: string, opts: Partial<Parameters<typeof validateManifest>[1]> = {}) {
  const rows = manifestRows(csv);
  return validateManifest(rows, {
    expect: { width: 2048, height: 1152 },
    facts: facts(Object.fromEntries(rows.map((r) => [r.path, {}]))),
    batchFiles: rows.map((r) => r.path),
    index: indexRows(INDEX),
    ...opts,
  });
}

describe('parseCsv / manifestRows', () => {
  it('reads quoted fields and trims', () => {
    const rows = parseCsv('a,b\n"x, y","q""z"\n');
    assert.deepEqual(rows, [{ a: 'x, y', b: 'q"z' }]);
  });
  it('parses the manifest shape', () => {
    const rows = manifestRows(
      `${HEADER}\nRookie/batch-01/0001.webp,mazda,3,BP,EG,2024,front-three-quarter\n`,
    );
    assert.equal(rows[0].generationCode, 'BP');
    assert.equal(rows[0].modelYear, 2024);
    assert.equal(rows[0].line, 2);
  });
});

describe('webpDimensions', () => {
  it('reads VP8X canvas size', () => {
    const buf = Buffer.alloc(30);
    buf.write('RIFF', 0, 'ascii');
    buf.write('WEBP', 8, 'ascii');
    buf.write('VP8X', 12, 'ascii');
    buf.writeUIntLE(2047, 24, 3);
    buf.writeUIntLE(1151, 27, 3);
    assert.deepEqual(webpDimensions(buf), { width: 2048, height: 1152 });
  });
  it('reads VP8L packed size and rejects non-WebP', () => {
    const buf = Buffer.alloc(30);
    buf.write('RIFF', 0, 'ascii');
    buf.write('WEBP', 8, 'ascii');
    buf.write('VP8L', 12, 'ascii');
    buf[20] = 0x2f;
    buf.writeUInt32LE(2047 | (1151 << 14), 21);
    assert.deepEqual(webpDimensions(buf), { width: 2048, height: 1152 });
    assert.equal(webpDimensions(Buffer.from('not an image at all........')), null);
  });
});

describe('validateManifest', () => {
  it('matches a clean row exactly and lists missing angles', () => {
    const report = validate(
      `${HEADER}\nRookie/batch-01/0001.webp,mazda,3,BP,EG,2024,front-three-quarter\n`,
    );
    assert.equal(reportIsClean(report), true, JSON.stringify(report.errors));
    assert.equal(report.matched, 1);
    assert.equal(report.verdicts[0].matched?.productionYearId, 'py-1');
    assert.equal(report.missingAngles['mazda/3/BP'].length, 7);
  });

  it('reports unmatched generation and production year without guessing', () => {
    const report = validate(
      [
        HEADER,
        'Rookie/batch-01/0001.webp,mazda,3,XX,EG,2024,front',
        'Rookie/batch-01/0002.webp,mazda,3,BP,EG,2030,side',
        'Rookie/batch-01/0003.webp,mazda,3,BP,US,2024,rear',
      ].join('\n'),
    );
    assert.equal(report.matched, 0);
    assert.equal(report.unmatched.length, 3);
    assert.match(report.unmatched[0].reason, /no generation/);
    assert.match(report.unmatched[1].reason, /no production year/);
    assert.equal(reportIsClean(report), false);
  });

  it('flags bad path, bad angle, missing file, wrong dimensions', () => {
    const csv = [
      HEADER,
      'elsewhere/0001.webp,mazda,3,BP,EG,2024,front',
      'Rookie/batch-01/0002.webp,mazda,3,BP,EG,2024,diagonal',
      'Rookie/batch-01/0003.webp,mazda,3,BP,EG,2024,side',
      'Rookie/batch-01/0004.webp,mazda,3,BP,EG,2024,rear',
    ].join('\n');
    const rows = manifestRows(csv);
    const report = validateManifest(rows, {
      expect: { width: 2048, height: 1152 },
      facts: facts({
        'Rookie/batch-01/0002.webp': {},
        'Rookie/batch-01/0004.webp': { width: 1024, height: 576 },
      }),
      batchFiles: ['Rookie/batch-01/0002.webp', 'Rookie/batch-01/0004.webp'],
      index: indexRows(INDEX),
    });
    const all = report.errors.map((e) => e.error).join('\n');
    assert.match(all, /path must match/);
    assert.match(all, /angle must be one of/);
    assert.match(all, /file does not exist/);
    assert.match(all, /dimensions 1024x576/);
  });

  it('flags duplicate path, duplicate generation angle, duplicate content, orphans', () => {
    const csv = [
      HEADER,
      'Rookie/batch-01/0001.webp,mazda,3,BP,EG,2024,front',
      'Rookie/batch-01/0001.webp,mazda,3,BP,EG,2024,side',
      'Rookie/batch-01/0002.webp,mazda,3,BP,EG,2024,front',
      'Rookie/batch-01/0003.webp,mazda,3,BP,EG,2024,rear',
    ].join('\n');
    const rows = manifestRows(csv);
    const report = validateManifest(rows, {
      expect: null,
      facts: facts({
        'Rookie/batch-01/0001.webp': { sha256: 'same' },
        'Rookie/batch-01/0002.webp': { sha256: 'other' },
        'Rookie/batch-01/0003.webp': { sha256: 'same' },
      }),
      batchFiles: [
        'Rookie/batch-01/0001.webp',
        'Rookie/batch-01/0002.webp',
        'Rookie/batch-01/0003.webp',
        'Rookie/batch-01/9999.webp',
      ],
      index: indexRows(INDEX),
    });
    const all = report.errors.map((e) => e.error).join('\n');
    assert.match(all, /duplicate path/);
    assert.match(all, /duplicate angle for generation/);
    assert.match(all, /duplicate file content/);
    assert.deepEqual(report.orphans, ['Rookie/batch-01/9999.webp']);
  });

  it('without an index every row is unmatched, never guessed', () => {
    const report = validate(`${HEADER}\nRookie/batch-01/0001.webp,mazda,3,BP,EG,2024,front\n`, {
      index: null,
    });
    assert.equal(report.matched, 0);
    assert.match(report.unmatched[0].reason, /no generation index/);
  });
});

describe('writeReportToDb', () => {
  it('refuses an unclean report', async () => {
    const report = validate(`${HEADER}\nRookie/batch-01/0001.webp,mazda,3,XX,EG,2024,front\n`);
    const client: DbClient = {
      connect: async () => {},
      query: async () => ({ rows: [] }),
      end: async () => {},
    };
    await assert.rejects(() => writeReportToDb(client, report), /refusing to write/);
  });

  it('writes draft/not-displayed rows idempotently (second run inserts nothing)', async () => {
    const report = validate(
      `${HEADER}\nRookie/batch-01/0001.webp,mazda,3,BP,EG,2024,front-three-quarter\n`,
    );
    const seen = new Set<string>();
    const queries: string[] = [];
    const client: DbClient = {
      connect: async () => {},
      end: async () => {},
      query: async (text: string, values?: unknown[]) => {
        queries.push(text);
        if (text.includes('INSERT INTO media_assets')) {
          assert.match(text, /ON CONFLICT \(storage_key\)/);
          assert.match(text, /'draft'/);
          return { rows: [{ id: 'asset-1' }] } as never;
        }
        if (text.includes('INSERT INTO vehicle_images')) {
          assert.match(text, /NOT EXISTS/);
          assert.doesNotMatch(text, /displayed|owner_generated|published/);
          const key = `${values?.[0]}|${values?.[1]}|${values?.[3]}`;
          if (seen.has(key)) return { rows: [] } as never;
          seen.add(key);
          return { rows: [{ id: 'img-1' }] } as never;
        }
        return { rows: [] } as never;
      },
    };
    const first = await writeReportToDb(client, report);
    assert.equal(first.imagesInserted, 1);
    const second = await writeReportToDb(client, report);
    assert.equal(second.imagesInserted, 0);
    assert.equal(second.imagesExisting, 1);
  });
});

describe('viewTypeForAngle', () => {
  it('maps the eight angles', () => {
    assert.equal(viewTypeForAngle('front'), 'exterior');
    assert.equal(viewTypeForAngle('interior-seats'), 'interior');
    assert.equal(viewTypeForAngle('detail'), 'detail');
  });
});
