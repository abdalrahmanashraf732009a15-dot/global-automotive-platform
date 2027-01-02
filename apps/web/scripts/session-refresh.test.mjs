/**
 * The session refresh runs on every page, so its response body must be
 * consumed even though nothing reads it for content.
 *
 * An unread chunked response keeps its connection open indefinitely in
 * Chrome: the request never finishes, the page never reaches network idle,
 * and every axe navigation (waitUntil: networkidle0) timed out on the first
 * page. The fetch resolving is not the request finishing — only reading or
 * cancelling the body closes it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('the session refresh consumes its response body', () => {
  const source = readFileSync(join(webRoot, 'src', 'components', 'SessionRefresh.tsx'), 'utf8');
  assert.match(source, /fetch\('\/api\/auth\/refresh'/, 'refresh call not found');
  assert.match(
    source,
    /await res\?\.(text\(\)|body\?\.cancel\(\))/,
    'the refresh response body must be read or cancelled, or its connection never closes',
  );
});

test('refresh and logout serialise on one lock, sign-out stops renewal', () => {
  const state = readFileSync(join(webRoot, 'src', 'components', 'session-state.ts'), 'utf8');
  const refresh = readFileSync(join(webRoot, 'src', 'components', 'SessionRefresh.tsx'), 'utf8');
  const account = readFileSync(
    join(webRoot, 'src', 'components', 'AccountSessionActions.tsx'),
    'utf8',
  );
  assert.match(state, /navigator\.locks\.request\('gap-session-refresh', run\)/);
  assert.match(refresh, /withSessionLock\(run\)/);
  assert.match(account, /withSessionLock\(\(\) =>\s+fetch\('\/api\/auth\/logout'/);
  assert.match(refresh, /onSignedOut\(\(\) => \{\s+stopped = true;/);
  assert.match(refresh, /if \(stopped \|\| !due\(\)\) return;/);
});

test('community writes and garage busy are generation/action scoped', () => {
  const feed = readFileSync(join(webRoot, 'src', 'components', 'CommunityFeed.tsx'), 'utf8');
  const garage = readFileSync(join(webRoot, 'src', 'components', 'GarageBoard.tsx'), 'utf8');
  /* A late publish success must not clear the next account's composer. */
  assert.match(feed, /if \(gen !== sessionGen\.current\) return;\s+if \(!imageUrl\)/);
  assert.match(feed, /if \(!viewerCurrent\) return;\s+setText\(''\);/);
  /* Reopening comments refetches in the background. */
  assert.match(feed, /fetchComments\(post, Boolean\(comments\[post\.id\]\)\)/);
  assert.match(feed, /background = false/);
  /* Garage busy is per action and reloads after writes are quiet. */
  assert.match(garage, /beginBusy\(`remove:\$\{v\.id\}`\)/);
  assert.match(garage, /await load\(true\)/);
  assert.doesNotMatch(garage, /const \[busy, setBusy\]/);
});
