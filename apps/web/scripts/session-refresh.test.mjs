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
  assert.match(
    feed,
    /if \(!viewerCurrent\) return;[\s\S]{0,400}?postAttemptRef\.current = null;\s+setText\(''\);/,
  );
  /* Reopening comments refetches in the background. */
  assert.match(feed, /fetchComments\(post, Boolean\(comments\[post\.id\]\)\)/);
  assert.match(feed, /background = false/);
  /* Garage busy is per action and reloads after writes are quiet. */
  assert.match(garage, /beginBusy\(`remove:\$\{v\.id\}`\)/);
  assert.match(garage, /await load\(true\)/);
  assert.doesNotMatch(garage, /const \[busy, setBusy\]/);
});

test('community draft is owner-bound v2 and restored only after proof', () => {
  const feed = readFileSync(join(webRoot, 'src', 'components', 'CommunityFeed.tsx'), 'utf8');
  const state = readFileSync(join(webRoot, 'src', 'components', 'session-state.ts'), 'utf8');
  const me = readFileSync(join(webRoot, 'src', 'app', 'api', 'account', 'me', 'route.ts'), 'utf8');
  /* The identity route is narrow: own id only, never email/roles. */
  assert.match(me, /apiWithAuth\('\/users\/me'/);
  assert.match(me, /\{ id: data\.id \}/);
  assert.doesNotMatch(me, /data\.(email|roles|localeCode)/);
  /* v2 shape written only under a proven owner; v1 deleted unread. */
  assert.match(
    feed,
    /v: 2,\s+ownerId,\s+text: nextText,\s+alt: nextAlt,\s+savedAt: Date\.now\(\),/,
  );
  assert.match(feed, /d\.v !== 2 \|\| typeof d\.ownerId !== 'string'/);
  assert.match(feed, /const ownerId = provenOwnerRef\.current;\s+if \(!ownerId\)/);
  /* Restore happens in proof, for the matching owner only; a different
     proven owner deletes the stored draft. */
  assert.match(feed, /fetch\('\/api\/account\/me'/);
  /* The renewal inside proof carries no abort signal (rotated-token
     reuse would revoke the session family). */
  assert.doesNotMatch(feed, /auth\/refresh',[\s\S]{0,200}signal:/);
  assert.match(feed, /stored\.ownerId !== ownerId/);
  assert.match(feed, /setDraftState\('restored'\)/);
  /* A session switch no longer deletes the sealed draft blind; the
     explicit sign-out still does. */
  assert.doesNotMatch(state, /session-changed'\) \{\s+try \{\s+window\.localStorage\.removeItem/);
  assert.match(state, /type === 'signed-out'\) \{\s+try \{\s+window\.localStorage\.removeItem/);
});

test('community/garage/profile writes cancel with the session, stale 401s stay silent', () => {
  const feed = readFileSync(join(webRoot, 'src', 'components', 'CommunityFeed.tsx'), 'utf8');
  const garage = readFileSync(join(webRoot, 'src', 'components', 'GarageBoard.tsx'), 'utf8');
  const profile = readFileSync(join(webRoot, 'src', 'components', 'AccountProfile.tsx'), 'utf8');
  const auth = readFileSync(join(webRoot, 'src', 'lib', 'server-auth.ts'), 'utf8');
  for (const source of [feed, garage]) {
    assert.match(source, /writeControllers = useRef\(new Map<string, AbortController>\(\)\)/);
    assert.match(source, /signal: controller\.signal/);
    assert.match(source, /error\.name === 'AbortError'/);
  }
  assert.match(profile, /saveController = useRef<AbortController \| null>\(null\)/);
  assert.match(profile, /signal: controller\.signal/);
  /* Session loss cancels every community write and resets busy. */
  assert.match(
    feed,
    /sessionGen\.current\+\+;\s+commentAttemptsRef\.current\.clear\(\);\s+abortWrites\(\);\s+busyKeysRef\.current\.clear\(\)/,
  );
  assert.match(feed, /publishingRef\.current = false;\s+setPublishing\(false\)/);
  /* Generation check before every writeFailed (publish upload, publish,
     act, comment, report): a previous session's 401 announces nothing. */
  const guarded = feed.match(/if \(gen === sessionGen\.current\) writeFailed\(/g) ?? [];
  assert.equal(guarded.length, 5);
  /* Ref re-entry guards for publish and load-more. */
  assert.match(feed, /if \(!body \|\| publishingRef\.current\) return;/);
  assert.match(feed, /if \(loadingMoreRef\.current \|\| loadingMore \|\| !hasMore\) return;/);
  /* The proxy signal reaches the API call, and an aborted caller is
     never retried after a token refresh. */
  assert.match(
    auth,
    /res\.status === 401 && !init\.signal\?\.aborted && \(await refreshSession\(\)\)/,
  );
  for (const rel of [
    join('src', 'app', 'api', 'community', '[...path]', 'route.ts'),
    join('src', 'lib', 'garage-proxy.ts'),
    join('src', 'app', 'api', 'account', 'profile', 'route.ts'),
  ]) {
    assert.match(readFileSync(join(webRoot, rel), 'utf8'), /signal: req\.signal/, rel);
  }
});
