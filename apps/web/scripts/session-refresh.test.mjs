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
