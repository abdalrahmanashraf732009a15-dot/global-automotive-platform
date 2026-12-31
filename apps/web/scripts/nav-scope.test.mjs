/**
 * No link points at a route that has nothing behind it.
 *
 * The owner's reference (2026-12-10) puts Compare and My Garage in the header,
 * and both pages exist and render an honest state, the garage's empty one
 * included, so both are in the bar again. Community joined them when its page
 * landed: the route answers with an honest "not open yet" state rather than a 404,
 * so it is a real page and the bar may link it. The account area joined them when
 * the full account/garage/community-viewer surfaces were built behind their
 * branch-review flags: /account renders its real session, offers and penalties
 * either way and states the closed reason for profile editing while the flag is
 * shut, so it is a real page too. What stays out is anything with no page at all.
 * A control that leads nowhere reads
 * as a broken product, which is what this test keeps out of the source. The admin
 * console is allowed to send a signed-out visitor to the admin sign-in, so
 * `/login` is permitted there and nowhere else.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const srcRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

function files(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...files(full));
    else if (entry.endsWith('.tsx')) out.push(full);
  }
  return out;
}

const DEFERRED = [];

test('no link points at a deferred or excluded route', () => {
  const offences = [];
  for (const file of files(srcRoot)) {
    const rel = path.relative(srcRoot, file);
    const text = readFileSync(file, 'utf8');
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      const isLink = /href=|redirect\(/.test(line);
      if (!isLink) return;
      for (const route of DEFERRED) {
        if (line.includes(route)) offences.push(`${rel}:${i + 1} -> ${route}`);
      }
      if (line.includes('/login') && !rel.startsWith(`app${path.sep}[locale]${path.sep}admin`)) {
        offences.push(`${rel}:${i + 1} -> /login (only the admin console may link it)`);
      }
    });
  }
  assert.deepEqual(offences, [], `links to deferred routes:\n${offences.join('\n')}`);
});

test('the header navigation offers real pages only', () => {
  const layout = readFileSync(path.join(srcRoot, 'app/[locale]/layout.tsx'), 'utf8');
  const navBlock = layout.slice(layout.indexOf('const navItems'), layout.indexOf('return ('));
  const hrefs = [...navBlock.matchAll(/href:\s*`([^`]+)`/g)].map((m) => m[1]);
  assert.ok(hrefs.length >= 3, 'the header navigation lost its links');
  for (const href of hrefs) {
    for (const route of [...DEFERRED, '/login']) {
      assert.ok(!href.includes(route), `header links a deferred route: ${href}`);
    }
  }
});
