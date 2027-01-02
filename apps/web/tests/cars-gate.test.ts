/**
 * The gate on `/cars/*`.
 *
 * The pages stopped showing a withheld picture long ago; the file kept answering at
 * its own URL, because it is a file in `public` and the filesystem served it before
 * any rule could. This test holds the three things that make the gate real:
 *
 *  - the path shapes it accepts, and the ones it refuses before asking anything;
 *  - the decision itself, against both records: the picture's display record and the
 *    `vehicle_images` rows that place it on a car;
 *  - the answer over HTTP, driven through the same `serveCarsPicture` the route
 *    handler calls, with the real files in `public/cars`: a picture served, then the
 *    same URL refused the moment the record changes, with no body and no cache.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { register } from 'node:module';

/* The application's modules import each other without a file extension, which Next
   resolves and node --experimental-strip-types does not. Same hook as
   photo-coverage.test.mjs, so the test exercises the real modules. */
register(
  'data:text/javascript,' +
    encodeURIComponent(`
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (specifier.startsWith('.') && !/\\.[cm]?[jt]s$/.test(specifier)) {
      return next(specifier + '.ts', context);
    }
    throw error;
  }
}`),
);

/* The gate reads the picture from `process.cwd()/public/cars`, the same way
   `car-photos.ts` does, because that is where the app's own root is when Next runs it.
   The test sets the working directory to the app so it answers the same wherever the
   runner started. */
process.chdir(new URL('..', import.meta.url).pathname);

const { carsFileFromPath, gateCarsFile } = await import('../src/lib/cars-gate.ts');
const { serveCarsPicture } = await import('../src/lib/cars-serve.ts');

/* The first picture of the owner's pass, the one the production URL was probed with:
   it is on disk, and the map puts it on the owner's record. */
const FILE = 'image-53e82e3c.jpg';
const OWNER_RECORD = 'cars-pass-images';

const DISPLAYED = {
  display_status: 'displayed',
  licence: 'OWNER-GENERATED',
  reason: 'OWNER-GENERATED: the owner delivered these files himself',
  verified_by: 'owner: Abdelrahman Ashraf',
  verified_at: '2026-12-22T00:36:00+02:00',
};
const PUBLISHED_ROW = { status: 'published', display_status: 'displayed' };

/* ---------- the path ---------- */

test('the three shapes the site serves are accepted', () => {
  assert.deepEqual(carsFileFromPath([FILE]), { dir: '', file: FILE });
  assert.deepEqual(carsFileFromPath(['840', FILE]), { dir: '840', file: FILE });
  assert.deepEqual(carsFileFromPath(['1680', FILE]), { dir: '1680', file: FILE });
});

test('anything else is refused before a record is read', () => {
  for (const segments of [
    [],
    ['a', 'b', FILE],
    ['420', FILE],
    ['840'],
    ['../../etc/passwd'],
    ['840', '../../etc/passwd'],
    ['image-53e82e3c.txt'],
    ['840', 'image-53e82e3c.jpg.bak'],
    ['.jpg'],
  ]) {
    assert.equal(carsFileFromPath(segments), null, JSON.stringify(segments));
  }
});

/* ---------- the decision ---------- */

test('a displayed record and a published row serve the picture', () => {
  assert.deepEqual(
    gateCarsFile({ recordId: OWNER_RECORD, record: DISPLAYED, imageRows: [PUBLISHED_ROW] }),
    { serve: true, reason: 'served' },
  );
});

test('no record for the file is a refusal', () => {
  assert.deepEqual(
    gateCarsFile({ recordId: null, record: DISPLAYED, imageRows: [PUBLISHED_ROW] }),
    {
      serve: false,
      reason: 'no-record',
    },
  );
});

test('a record that is not displayed, or has no licence of the seven, is a refusal', () => {
  for (const record of [
    null,
    { ...DISPLAYED, display_status: 'not_displayed' },
    { ...DISPLAYED, display_status: 'withheld' },
    { ...DISPLAYED, licence: 'UNKNOWN: owner statement, not a licence' },
    { ...DISPLAYED, licence: null },
    { ...DISPLAYED, verified_by: null },
    { ...DISPLAYED, verified_at: null },
    { ...DISPLAYED, reason: 'source unknown, pending owner confirmation' },
  ]) {
    assert.equal(
      gateCarsFile({ recordId: OWNER_RECORD, record, imageRows: [PUBLISHED_ROW] }).serve,
      false,
      JSON.stringify(record),
    );
  }
});

test('a database that could not be read is a refusal, not a pass', () => {
  assert.deepEqual(gateCarsFile({ recordId: OWNER_RECORD, record: DISPLAYED, imageRows: null }), {
    serve: false,
    reason: 'no-state',
  });
});

test('a file no row places on a car is a refusal', () => {
  assert.deepEqual(gateCarsFile({ recordId: OWNER_RECORD, record: DISPLAYED, imageRows: [] }), {
    serve: false,
    reason: 'no-image-row',
  });
});

test('one withheld row hides the file, even next to a displayed one', () => {
  assert.deepEqual(
    gateCarsFile({
      recordId: OWNER_RECORD,
      record: DISPLAYED,
      imageRows: [PUBLISHED_ROW, { status: 'published', display_status: 'withheld' }],
    }),
    { serve: false, reason: 'image-withheld' },
  );
});

test('a row taken out of publication hides the file (the containment plan writes in_review)', () => {
  for (const status of ['in_review', 'archived', 'draft']) {
    assert.deepEqual(
      gateCarsFile({
        recordId: OWNER_RECORD,
        record: DISPLAYED,
        imageRows: [{ status, display_status: 'displayed' }],
      }),
      { serve: false, reason: 'image-unpublished' },
      status,
    );
  }
});

/* ---------- the answer over HTTP ---------- */

/** A server that answers exactly what the route handler answers, from the same code. */
async function startServer(getFacts: () => { record: unknown; imageRows: unknown }) {
  const server = createServer(async (req, res) => {
    const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
    const segments = pathname
      .replace(/^\/cars\/?/, '')
      .split('/')
      .filter(Boolean);
    const result = await serveCarsPicture(
      { method: req.method ?? 'GET', headers: new Headers(req.headers as Record<string, string>) },
      segments,
      {
        readFacts: async (recordId: string | null) => {
          const facts = getFacts();
          return {
            recordId,
            record: facts.record as never,
            imageRows: facts.imageRows as never,
          };
        },
      },
    );
    res.writeHead(result.status, Object.fromEntries(result.headers.entries()));
    res.end(result.body ? Buffer.from(result.body) : undefined);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  return { base: `http://127.0.0.1:${port}`, close: () => new Promise((d) => server.close(d)) };
}

test('the same URL serves the picture, then refuses it once the record says so', async () => {
  let state: { record: unknown; imageRows: unknown } = {
    record: DISPLAYED,
    imageRows: [PUBLISHED_ROW],
  };
  const server = await startServer(() => state);
  try {
    /* Before: the record allows it. The bytes are the file's own, the type is the
       file's, and the copy has to be revalidated rather than outlive the record. */
    const before = await fetch(`${server.base}/cars/840/${FILE}`);
    assert.equal(before.status, 200);
    assert.equal(before.headers.get('content-type'), 'image/jpeg');
    assert.equal(
      before.headers.get('cache-control'),
      'public, max-age=0, s-maxage=0, must-revalidate',
    );
    const bytes = new Uint8Array(await before.arrayBuffer());
    assert.ok(bytes.byteLength > 10_000, `served ${bytes.byteLength} bytes`);
    assert.equal(Number(before.headers.get('content-length')), bytes.byteLength);

    /* The containment write: the row is withheld and taken out of publication. */
    state = {
      record: DISPLAYED,
      imageRows: [{ status: 'in_review', display_status: 'withheld' }],
    };

    /* After: the same URL, no body, no cache, and nothing that says the file exists. */
    const after = await fetch(`${server.base}/cars/840/${FILE}`);
    assert.equal(after.status, 404);
    assert.equal(after.headers.get('cache-control'), 'no-store');
    assert.equal(after.headers.get('etag'), null);
    assert.equal((await after.arrayBuffer()).byteLength, 0);

    /* And the source file at its own path is refused by the same rule. */
    const source = await fetch(`${server.base}/cars/${FILE}`);
    assert.equal(source.status, 404);
  } finally {
    await server.close();
  }
});

/* ---------- the owner's condition of 2026-12-29, over HTTP ----------
 *
 * "The gate must refuse on `vehicle_images` withheld or archived even when
 * `media_assets.display_status` is still displayed." These three cases drive the exact
 * combinations through `serveCarsPicture`, so the answer is measured and not inferred
 * from the decision table: each one is a 404, no body, and nothing to cache.
 */

async function assertRefused(record: unknown, imageRows: unknown, label: string): Promise<void> {
  const server = await startServer(() => ({ record, imageRows }));
  try {
    for (const path of [`/cars/${FILE}`, `/cars/840/${FILE}`, `/cars/1680/${FILE}`]) {
      const response = await fetch(`${server.base}${path}`);
      assert.equal(response.status, 404, `${label}: ${path} status`);
      assert.equal(response.headers.get('cache-control'), 'no-store', `${label}: ${path} cache`);
      assert.equal(response.headers.get('etag'), null, `${label}: ${path} etag`);
      assert.equal((await response.arrayBuffer()).byteLength, 0, `${label}: ${path} body`);
    }
  } finally {
    await server.close();
  }
}

test('the asset record displayed, the image row withheld: 404 on every path', async () => {
  await assertRefused(
    DISPLAYED,
    [{ status: 'published', display_status: 'withheld' }],
    'displayed record + withheld row',
  );
});

test('the asset record displayed, the image row archived: 404 on every path', async () => {
  await assertRefused(
    DISPLAYED,
    [{ status: 'archived', display_status: 'displayed' }],
    'displayed record + archived row',
  );
  /* The containment plan's archive writes all three fields at once. */
  await assertRefused(
    DISPLAYED,
    [{ status: 'archived', display_status: 'withheld' }],
    'displayed record + archived and withheld row',
  );
});

test('the asset record displayed, the image row published but not_displayed: 404 on every path', async () => {
  await assertRefused(
    DISPLAYED,
    [{ status: 'published', display_status: 'not_displayed' }],
    'displayed record + not_displayed row',
  );
  await assertRefused(
    DISPLAYED,
    [PUBLISHED_ROW, { status: 'published', display_status: 'not_displayed' }],
    'one displayed row + one not_displayed row',
  );
});

test('the image row displayed, the asset record withheld: 404 on every path', async () => {
  /* `media_assets.display_status` is CHECKed to displayed/not_displayed in the schema,
     so `withheld` cannot be stored there today; `not_displayed` is the value that means
     "do not show". Both are refused, and so is a record that lost its licence. */
  await assertRefused(
    { ...DISPLAYED, display_status: 'withheld' },
    [PUBLISHED_ROW],
    'withheld record + displayed row',
  );
  await assertRefused(
    { ...DISPLAYED, display_status: 'not_displayed' },
    [PUBLISHED_ROW],
    'not_displayed record + displayed row',
  );
  await assertRefused(
    { ...DISPLAYED, licence: 'UNKNOWN: owner statement, not a licence' },
    [PUBLISHED_ROW],
    'no licence of the seven + displayed row',
  );
});

test('a conditional request gets 304 without the picture', async () => {
  const server = await startServer(() => ({ record: DISPLAYED, imageRows: [PUBLISHED_ROW] }));
  try {
    const first = await fetch(`${server.base}/cars/${FILE}`);
    const etag = first.headers.get('etag');
    assert.ok(etag);
    const second = await fetch(`${server.base}/cars/${FILE}`, {
      headers: { 'if-none-match': etag },
    });
    assert.equal(second.status, 304);
    assert.equal((await second.arrayBuffer()).byteLength, 0);
  } finally {
    await server.close();
  }
});

test('a file the map does not list, and a path that is not a picture, are both 404', async () => {
  const server = await startServer(() => ({ record: DISPLAYED, imageRows: [PUBLISHED_ROW] }));
  try {
    /* The stub answers for any record, so the map is what refuses this one. */
    const unknown = await fetch(`${server.base}/cars/not-a-file.jpg`);
    assert.equal(unknown.status, 404);
    const text = await fetch(`${server.base}/cars/${FILE.replace('.jpg', '.txt')}`);
    assert.equal(text.status, 404);
  } finally {
    await server.close();
  }
});
