import assert from 'node:assert/strict';
import { test } from 'node:test';

import { categoryConflict } from '../publish-guard.js';

test('a shoe set filed under brake drums is held, whichever language names it', () => {
  assert.match(
    categoryConflict('ATE brake shoe set 03.0137-0150.2', 'brake-drum') ?? '',
    /brake shoe/,
  );
  assert.match(
    categoryConflict('Bremsbackensatz Vorderachse', 'brake-drum') ?? '',
    /bremsbackensatz/,
  );
});

test('the same row in its own category is not held', () => {
  assert.equal(categoryConflict('ATE brake shoe set 03.0137-0150.2', 'brake-shoe'), null);
  assert.equal(categoryConflict('Bremstrommel hinterachse', 'brake-drum'), null);
});

test('a name that names no component is not judged', () => {
  assert.equal(categoryConflict('ATE 03.0137-0150.2', 'brake-drum'), null);
  assert.equal(categoryConflict('', 'brake-shoe'), null);
});

test('a conflict is reported with both sides, so a reviewer can see what disagreed', () => {
  const reason = categoryConflict('Brake drum 123', 'brake-shoe');
  assert.ok(reason);
  assert.match(reason, /brake drum/);
  assert.match(reason, /brake-shoe/);
});
