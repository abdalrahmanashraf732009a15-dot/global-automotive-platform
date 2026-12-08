// Phase K collector unit tests. The collector is plain TypeScript with no imports, so
// node's type stripping can run it directly; the browser it talks to is faked here, and
// the real browser path is covered by e2e/analytics.spec.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ENDPOINT,
  SESSION_KEY,
  flush,
  routeTemplate,
  sessionId,
  track,
  trackingAllowed,
  __test,
} from '../src/lib/analytics.ts';

function fakeBrowser({ dnt = null, gpc = false, lang = 'ar', path = '/ar/cars' } = {}) {
  const store = new Map();
  const beacons = [];
  globalThis.window = {
    sessionStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
    },
    location: { pathname: path },
    document: {
      documentElement: { lang },
      visibilityState: 'visible',
      addEventListener: () => {},
    },
    addEventListener: () => {},
  };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    writable: true,
    value: {
      doNotTrack: dnt,
      globalPrivacyControl: gpc,
      sendBeacon: (url, blob) => {
        beacons.push({ url, blob });
        return true;
      },
    },
  });
  return { store, beacons };
}

function clearBrowser() {
  delete globalThis.window;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    writable: true,
    value: { doNotTrack: null },
  });
  __test.reset();
}

test('routeTemplate keeps the shape of a page and drops ids and query strings', () => {
  assert.equal(routeTemplate('/ar/cars'), '/ar/cars');
  assert.equal(routeTemplate('/ar/cars/8b0c1c1e-1111-2222-3333-444455556666'), '/ar/cars/[id]');
  assert.equal(routeTemplate('/en/cars/42'), '/en/cars/[id]');
  assert.equal(routeTemplate('/ar/cars?make=bmw'), '/ar/cars');
  assert.equal(routeTemplate('/'), '/');
  assert.equal(routeTemplate(`/${'x'.repeat(200)}`), '/');
});

test('nothing is collected without a browser', () => {
  clearBrowser();
  assert.equal(trackingAllowed(), false);
  track('catalog_view', { result_count: 3 });
  assert.equal(__test.queued().length, 0);
});

test('a tracked event carries the closed payload and nothing about the visitor', async () => {
  const { beacons, store } = fakeBrowser();
  __test.reset();
  track('catalog_view', { result_count: 5, filtered: false }, { once: 'catalog' });
  const queued = __test.queued();
  assert.equal(queued.length, 1);
  const [event] = queued;
  assert.equal(event.name, 'catalog_view');
  assert.equal(event.locale, 'ar');
  assert.equal(event.route, '/ar/cars');
  assert.deepEqual(event.props, { result_count: 5, filtered: false });
  assert.match(event.sessionId, /^[0-9a-f-]{36}$/);
  assert.match(event.eventId, /^[0-9a-f-]{36}$/);
  assert.ok(store.has(SESSION_KEY), 'the session id lives in sessionStorage');

  // The timer path uses fetch(keepalive), so the body is a normal request a test can read.
  const fetched = [];
  globalThis.fetch = (url, init) => {
    fetched.push({ url, init });
    return Promise.resolve({ ok: true });
  };
  flush();
  assert.equal(fetched.length, 1);
  assert.equal(fetched[0].url, ENDPOINT);
  assert.equal(fetched[0].init.keepalive, true);
  const body = JSON.parse(fetched[0].init.body);
  assert.equal(body.events.length, 1);
  assert.deepEqual(Object.keys(body.events[0]).sort(), [
    'eventId',
    'locale',
    'name',
    'occurredAt',
    'props',
    'route',
    'sessionId',
  ]);
  assert.equal(JSON.stringify(body).includes('query'), false);

  // The page-hide path uses sendBeacon, the only transport that survives a closing page.
  track('vehicle_view', { vehicle_id: '8b0c1c1e-1111-2222-3333-444455556666' });
  flush(true);
  assert.equal(beacons.length, 1);
  assert.equal(beacons[0].url, ENDPOINT);
  const beaconBody = JSON.parse(await beacons[0].blob.text());
  assert.equal(beaconBody.events[0].name, 'vehicle_view');
  delete globalThis.fetch;
  clearBrowser();
});

test('the same session id is reused for the whole tab', () => {
  const { store } = fakeBrowser();
  __test.reset();
  const first = sessionId();
  const second = sessionId();
  assert.equal(first, second);
  assert.equal(store.get(SESSION_KEY), first);
  clearBrowser();
});

test('once: a page view is counted once per page load, and a second value counts again', () => {
  fakeBrowser();
  __test.reset();
  track('catalog_view', { result_count: 5 }, { once: 'catalog' });
  track('catalog_view', { result_count: 5 }, { once: 'catalog' });
  assert.equal(__test.queued().length, 1);
  track('filter_applied', { filter: 'make', value: 'bmw' }, { once: 'make:bmw' });
  track('filter_applied', { filter: 'make', value: 'bmw' }, { once: 'make:bmw' });
  track('filter_applied', { filter: 'make', value: 'audi' }, { once: 'make:audi' });
  assert.equal(__test.queued().length, 3);
  clearBrowser();
});

test('Do Not Track and Global Privacy Control both switch collection off', () => {
  fakeBrowser({ dnt: '1' });
  assert.equal(trackingAllowed(), false);
  __test.reset();
  track('catalog_view', { result_count: 1 });
  assert.equal(__test.queued().length, 0);
  clearBrowser();

  fakeBrowser({ gpc: true });
  assert.equal(trackingAllowed(), false);
  clearBrowser();
});

test('a build can switch collection off entirely', () => {
  fakeBrowser();
  process.env.NEXT_PUBLIC_ANALYTICS_DISABLED = '1';
  try {
    assert.equal(trackingAllowed(), false);
  } finally {
    delete process.env.NEXT_PUBLIC_ANALYTICS_DISABLED;
  }
  clearBrowser();
});

test('blocked storage collects nothing instead of falling back to something identifying', () => {
  fakeBrowser();
  globalThis.window.sessionStorage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  };
  __test.reset();
  track('catalog_view', { result_count: 1 });
  assert.equal(__test.queued().length, 0);
  clearBrowser();
});
