/**
 * The parts proxy's address, and the prefix it must carry (META-007 F01).
 *
 * The two parts pages answered 500 because the proxy asked the API at
 * `${API_URL}/${path}`: the API's client surface lives under `/api/v1`, so every
 * call landed on a path the API does not serve. This test holds the address rule
 * and the one line in the route that makes the prefix come from `apiBase()`.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/parts-proxy-url.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { apiBase } from '../src/lib/api-base.ts';
import { partsProxyUrl } from '../src/lib/parts-proxy-url.ts';

const ROUTE = new URL('../src/app/api/parts/[...path]/route.ts', import.meta.url);

test('the version prefix is carried, so a list call reaches /api/v1/parts', () => {
  assert.equal(
    partsProxyUrl(['parts'], '?take=1', 'http://localhost:4000/api/v1'),
    'http://localhost:4000/api/v1/parts?take=1',
  );
});

test('a nested path keeps its segments and its query', () => {
  assert.equal(
    partsProxyUrl(['parts', 'ngk-bkr6e'], '', 'http://api:4000/api/v1'),
    'http://api:4000/api/v1/parts/ngk-bkr6e',
  );
  assert.equal(
    partsProxyUrl(['part-brands'], '?take=5', 'http://api:4000/api/v1'),
    'http://api:4000/api/v1/part-brands?take=5',
  );
});

test('slashes a caller adds are not doubled', () => {
  assert.equal(
    partsProxyUrl(['/parts/', '/ngk-bkr6e/'], '', 'http://api:4000/api/v1/'),
    'http://api:4000/api/v1/parts/ngk-bkr6e',
  );
});

test('apiBase is the origin plus /api/v1, with or without a trailing slash', () => {
  const saved = process.env.API_URL;
  try {
    process.env.API_URL = 'http://api:4000';
    assert.equal(apiBase(), 'http://api:4000/api/v1');
    process.env.API_URL = 'http://api:4000/';
    assert.equal(apiBase(), 'http://api:4000/api/v1');
    delete process.env.API_URL;
    assert.equal(apiBase(), 'http://localhost:4000/api/v1');
  } finally {
    if (saved === undefined) delete process.env.API_URL;
    else process.env.API_URL = saved;
  }
});

test('the route takes its base from apiBase, never from API_URL alone', () => {
  const source = readFileSync(ROUTE, 'utf8');
  assert.match(source, /import \{ apiBase \} from '@\/lib\/api-base';/);
  assert.match(source, /partsProxyUrl\(path, url\.search, apiBase\(\)\)/);
  assert.doesNotMatch(source, /process\.env\.API_URL/);
});
