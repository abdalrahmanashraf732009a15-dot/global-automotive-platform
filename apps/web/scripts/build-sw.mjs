// Compiles apps/web/src/app/sw.ts into apps/web/public/sw.js.
//
// The worker is TypeScript like the rest of the app, but the app's tsconfig has
// no WebWorker lib and the Next build never sees a file under public/, so the
// worker has its own tsconfig.sw.json and this one-step compile. The output is
// committed: it is the file the browser downloads, so a reviewer reads exactly
// what is served, and scripts/pwa.test.mjs recompiles the source and fails when
// the committed bytes drift from it.
//
// Usage: pnpm --filter @gap/web build:sw
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(here, '..');

const BANNER =
  '/* GENERATED FILE - do not edit. Source: apps/web/src/app/sw.ts. ' +
  'Rebuild with: pnpm --filter @gap/web build:sw */\n';

/** The exact bytes public/sw.js must contain, compiled fresh from the source. */
export function compileSw() {
  const out = mkdtempSync(join(tmpdir(), 'gap-sw-'));
  try {
    const tsc = join(webRoot, 'node_modules', '.bin', 'tsc');
    const result = spawnSync(tsc, ['-p', join(webRoot, 'tsconfig.sw.json'), '--outDir', out], {
      cwd: webRoot,
      encoding: 'utf8',
    });
    if (result.status !== 0) {
      throw new Error(
        `tsc failed (${result.status}):\n${result.stdout ?? ''}${result.stderr ?? ''}`,
      );
    }
    return BANNER + readFileSync(join(out, 'sw.js'), 'utf8');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

export function writeSw() {
  const target = join(webRoot, 'public', 'sw.js');
  writeFileSync(target, compileSw());
  return target;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = writeSw();
  console.log(`wrote ${target} (${readFileSync(target).length} bytes)`);
}
