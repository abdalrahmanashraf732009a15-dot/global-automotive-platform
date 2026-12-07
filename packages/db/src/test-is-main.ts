/**
 * Proves the entry guard's decision without a database and without a platform switch.
 * Run: pnpm --filter @gap/db test:is-main
 */
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDirectInvocation } from './is-main.js';

const self = fileURLToPath(import.meta.url);
const selfUrl = pathToFileURL(self).href;
const other = fileURLToPath(new URL('./seed.ts', import.meta.url));

// The invocation form: tsx runs this file, so argv[1] is this file.
assert.equal(isDirectInvocation(selfUrl, self), true, 'direct invocation must be detected');

// The import form: the module was loaded by something else, so argv[1] is that something else.
assert.equal(
  isDirectInvocation(selfUrl, other),
  false,
  'an import must not be taken for the entry',
);
assert.equal(isDirectInvocation(selfUrl, undefined), false, 'no argv[1] is not an invocation');
assert.equal(
  isDirectInvocation(pathToFileURL(other).href, self),
  false,
  'a different module is not the entry',
);

// Why the old spelling passed CI on Linux and could never pass on Windows.
const oldForm = `file://${self}`;
assert.equal(oldForm === selfUrl, true, 'on posix the hand-built string happens to match');
const windowsArgv1: string = 'C:\\Users\\owner\\gap\\packages\\db\\src\\seed.ts';
const windowsMeta: string = 'file:///C:/Users/owner/gap/packages/db/src/seed.ts';
const builtWindows: string = `file://${windowsArgv1}`;
assert.equal(builtWindows === windowsMeta, false, 'on Windows the hand-built string never matches');

// A path a hand-built `file://${argv1}` string mangles on every platform: pathToFileURL encodes
// the space as %20, so the old comparison returns false for a file that IS the entry.
const spaced = fileURLToPath(new URL('./a file with a space.ts', import.meta.url));
const spacedUrl = pathToFileURL(spaced).href;
assert.equal(`file://${spaced}` === spacedUrl, false, 'the hand-built string mangles a space');
assert.equal(
  isDirectInvocation(spacedUrl, spaced),
  true,
  'a path with a space is still a direct invocation',
);

console.log('is-main: direct invocation true, import false, old Windows form never equal');
