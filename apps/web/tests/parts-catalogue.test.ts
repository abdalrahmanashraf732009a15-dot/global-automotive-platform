/**
 * The two parts pages read the API from the server, and a failed read is a state
 * (META-008 BR01).
 *
 * What this holds:
 *  - the read goes to the API itself, under its `/api/v1` prefix, from the server
 *    — there is no web route in between, and the proxy that used to be one is gone
 *    from the tree and referenced nowhere;
 *  - an API that does not serve the parts routes answers 404 to every call, and the
 *    pages then render the site's unavailable block instead of throwing, which is
 *    what a page does when it lets the exception out and answers 500;
 *  - a part the API does not return is still a 404, so "this part does not exist"
 *    and "the catalogue could not be reached" stay two different sentences.
 *
 * The stub server is the API here: the test sets `API_URL` to it, so nothing
 * outside this process is reached and no database is needed.
 *
 * Run: node --import tsx --test apps/web/tests/parts-catalogue.test.ts
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadPart, loadParts } from '../src/lib/parts-catalogue';

type Answer = { status: number; body?: unknown };

/** A stand-in for the API: it records every path it is asked for. */
async function stub(handler: (path: string) => Answer) {
  const paths: string[] = [];
  const server = createServer((req, res) => {
    const path = req.url ?? '';
    paths.push(path);
    const answer = handler(path);
    res.statusCode = answer.status;
    res.setHeader('content-type', 'application/json');
    res.end(answer.body === undefined ? '' : JSON.stringify(answer.body));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const previous = process.env.API_URL;
  process.env.API_URL = `http://127.0.0.1:${port}`;
  return {
    paths,
    async close() {
      if (previous === undefined) delete process.env.API_URL;
      else process.env.API_URL = previous;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

const PART = {
  id: 'p1',
  sku: 'BKR6E',
  name: 'NGK BKR6E',
  slug: 'ngk-bkr6e',
  brandName: 'NGK',
  brandSlug: 'ngk',
  categoryName: 'Spark plug',
  categoryCode: 'spark-plug',
  verificationStatus: 'unverified',
  sourceName: 'NGK catalogue',
  hasImage: false,
  description: 'A spark plug.',
};

test('the list is read from the API under /api/v1, with no web route in between', async () => {
  const api = await stub((path) => {
    if (path.startsWith('/api/v1/parts?'))
      return { status: 200, body: { items: [PART], total: 1, take: 24, skip: 0 } };
    if (path === '/api/v1/part-brands')
      return { status: 200, body: [{ slug: 'ngk', name: 'NGK', parts: 1 }] };
    if (path === '/api/v1/part-categories')
      return { status: 200, body: [{ code: 'spark-plug', name: 'Spark plug', parts: 1 }] };
    return { status: 404 };
  });
  try {
    const loaded = await loadParts({ brand: 'ngk' });
    assert.equal(loaded.state, 'ok');
    if (loaded.state !== 'ok') return;
    assert.equal(loaded.parts.items.length, 1);
    assert.equal(loaded.brands[0].slug, 'ngk');
    assert.equal(loaded.categories[0].code, 'spark-plug');
    assert.ok(api.paths.includes('/api/v1/parts?brand=ngk'), api.paths.join(', '));
    assert.ok(api.paths.includes('/api/v1/part-brands'), api.paths.join(', '));
    assert.ok(api.paths.includes('/api/v1/part-categories'), api.paths.join(', '));
  } finally {
    await api.close();
  }
});

test('an API with no parts routes leaves the page unavailable, not thrown', async () => {
  /* phase-a's API carries only an empty PartsModule, so every one of these paths
     answers 404 there. The page must render a state, not a 500. */
  const api = await stub(() => ({ status: 404 }));
  try {
    const loaded = await loadParts({});
    assert.equal(loaded.state, 'unavailable');
    if (loaded.state !== 'unavailable') return;
    assert.equal(loaded.timedOut, false);
  } finally {
    await api.close();
  }
});

test('a part the API does not return is a 404, and a failed read is not', async () => {
  const api = await stub((path) => {
    if (path === '/api/v1/parts/unknown') return { status: 404 };
    if (path === '/api/v1/parts/broken') return { status: 500 };
    if (path === '/api/v1/parts/ngk-bkr6e') return { status: 200, body: PART };
    return { status: 404 };
  });
  try {
    assert.equal((await loadPart('unknown')).state, 'notfound');
    const ok = await loadPart('ngk-bkr6e');
    assert.equal(ok.state, 'ok');
    const broken = await loadPart('broken');
    assert.equal(broken.state, 'unavailable');
  } finally {
    await api.close();
  }
});

test('a read that runs out of time says so instead of hanging', async () => {
  /* This server accepts the request and never answers, which is the shape of a
     stalled API rather than a refusing one. */
  const slow = createServer(() => {});
  await new Promise<void>((resolve) => slow.listen(0, '127.0.0.1', resolve));
  const { port } = slow.address() as AddressInfo;
  const previous = process.env.API_URL;
  process.env.API_URL = `http://127.0.0.1:${port}`;
  try {
    const loaded = await loadPart('ngk-bkr6e');
    assert.equal(loaded.state, 'unavailable');
    if (loaded.state !== 'unavailable') return;
    assert.equal(loaded.timedOut, true);
  } finally {
    if (previous === undefined) delete process.env.API_URL;
    else process.env.API_URL = previous;
    await new Promise<void>((resolve) => slow.close(() => resolve()));
  }
});

test('the dead parts proxy is gone and nothing refers to it', () => {
  const web = fileURLToPath(new URL('..', import.meta.url));
  const needle = ['', 'api', 'parts'].join('/');
  assert.equal(existsSync(join(web, `src/app${needle}`)), false, 'the proxy route is still there');
  const self = fileURLToPath(import.meta.url);
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (
        /[.](ts|tsx|mjs)$/.test(entry.name) &&
        full !== self &&
        readFileSync(full, 'utf8').includes(needle)
      ) {
        offenders.push(full.slice(web.length));
      }
    }
  };
  walk(join(web, 'src'));
  walk(join(web, 'tests'));
  assert.deepEqual(offenders, []);
});
