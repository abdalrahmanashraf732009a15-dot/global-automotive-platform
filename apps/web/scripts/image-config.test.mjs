/**
 * The image optimizer's allowlist, asserted against next.config.ts.
 *
 * Gated pictures (/cars/*, section cards, AI renders, the world map) are
 * answered by gate route handlers that 404 a withheld file. If the optimizer
 * may fetch them over loopback, a request for a withheld picture becomes an
 * upstream-image failure in the log (the audi-a6 WebP CI failure), and a
 * served copy can outlive the record in the optimizer cache. The config must
 * therefore allowlist only ungated local artwork, allow no remote source,
 * and must not take the lazy way out of disabling optimization globally.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');

test('optimizer localPatterns allowlist excludes every gated prefix', () => {
  const block = config.match(/localPatterns:\s*\[([\s\S]*?)\]/)?.[1] ?? '';
  assert.ok(block.length > 0, 'next.config.ts must declare images.localPatterns');
  for (const gated of ['/cars/', '/images/sections/', '/images/vehicles/ai/', '/images/maps/']) {
    assert.ok(!block.includes(gated), `localPatterns must not allow ${gated}`);
  }
  assert.ok(!/pathname:\s*'\/\*\*'/.test(block), 'localPatterns must not allow everything');
});

test('no remote image source is allowed and optimization is not disabled', () => {
  assert.match(config, /remotePatterns:\s*\[\]/);
  assert.ok(!/unoptimized:\s*true/.test(config), 'images.unoptimized must stay off');
});

test('the allowlist is exactly the ungated artwork, with no loopback escape hatch', () => {
  // The Audi failure must not be "fixed" by letting the optimizer fetch a
  // gated picture over loopback (dangerouslyAllowLocalIP) or by widening
  // the allowlist: a withheld /cars/* picture stays refused before any
  // fetch, so it can neither error as an upstream image nor sit in the
  // optimizer cache after its record withholds it.
  const block = config.match(/localPatterns:\s*\[([\s\S]*?)\]/)?.[1] ?? '';
  const allowed = [...block.matchAll(/pathname:\s*'([^']+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(allowed, [
    '/hdri/**',
    '/icons/**',
    '/images/hero/**',
    '/models/**',
    '/studio/**',
  ]);
  assert.ok(
    !/dangerouslyAllowLocalIP/.test(config),
    'the optimizer must not be allowed to fetch non-public/loopback image URLs',
  );
});
