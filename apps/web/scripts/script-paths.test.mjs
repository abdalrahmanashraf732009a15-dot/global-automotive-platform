import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pathFromScript } from './script-paths.mjs';

const scriptUrl = new URL('./lighthouse-ci.mjs', import.meta.url).href;
const winScriptUrl = 'file:///C:/Users/ashraf.ezdan.MQ/gap/apps/web/scripts/lighthouse-ci.mjs';

test('on this platform the helper returns the same string .pathname returned, so nothing moves', () => {
  if (process.platform === 'win32') return; // the no-op claim is about Linux and macOS
  for (const rel of ['../lighthouse.config.json', '../../../docs/evidence/lighthouse/']) {
    assert.equal(pathFromScript(rel, scriptUrl), new URL(rel, scriptUrl).pathname);
  }
});

test('the old spelling is not a usable Windows path, which is the defect', () => {
  const old = new URL('../../../docs/evidence/lighthouse/', winScriptUrl).pathname;
  assert.equal(old, '/C:/Users/ashraf.ezdan.MQ/gap/docs/evidence/lighthouse/');
  assert.match(old, /^\/[A-Za-z]:/, 'a drive path with a slash in front of it');
});

test('the helper returns the Windows path the same URL stands for', () => {
  assert.equal(
    pathFromScript('../../../docs/evidence/lighthouse/', winScriptUrl, { windows: true }),
    'C:\\Users\\ashraf.ezdan.MQ\\gap\\docs\\evidence\\lighthouse\\',
  );
  assert.equal(
    pathFromScript('../lighthouse.config.json', winScriptUrl, { windows: true }),
    'C:\\Users\\ashraf.ezdan.MQ\\gap\\apps\\web\\lighthouse.config.json',
  );
});
