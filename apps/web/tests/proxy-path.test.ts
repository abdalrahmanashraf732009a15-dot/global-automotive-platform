import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeProxyPath } from '../src/lib/proxy-path.ts';

test('ordinary proxy segments join and re-encode', () => {
  assert.equal(safeProxyPath(['users', 'abc-123']), 'users/abc-123');
  assert.equal(safeProxyPath(['a b']), 'a%20b');
});

test('traversal and separator spellings are refused', () => {
  for (const path of [
    ['..', 'metrics'],
    ['../../metrics'],
    ['..%2f..%2fmetrics'],
    ['%2e%2e%2fmetrics'],
    ['a/b'],
    ['a\\b'],
    [''],
    [],
    ['ok', '..'],
  ]) {
    assert.equal(safeProxyPath(path), null, JSON.stringify(path));
  }
});
