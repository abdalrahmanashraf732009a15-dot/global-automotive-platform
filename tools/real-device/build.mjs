#!/usr/bin/env node
// Rebuilds the served measurement page from its source.
//
// `apps/web/public/real-device/app.js` is a committed build artifact: an esbuild
// bundle of `tools/real-device/app.js` with `three` resolved from
// `apps/web/node_modules` (see README.md in this directory). Nothing rebuilt it,
// so the source and the served bundle could drift apart and no check would notice.
// This script rebuilds the bundle, and with --check it fails when the committed
// bytes differ from a fresh build of the current source.
//
//   node tools/real-device/build.mjs           rewrite the bundle
//   node tools/real-device/build.mjs --check   fail if the bundle is stale
//
// The esbuild version is pinned in package.json because the committed bytes are
// only reproducible with the version that produced them.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const entry = path.join(root, 'tools/real-device/app.js');
const outfile = path.join(root, 'apps/web/public/real-device/app.js');
const check = process.argv.includes('--check');

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

const result = await build({
  entryPoints: [entry],
  absWorkingDir: root,
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  logLevel: 'warning',
  // `three` is a dependency of apps/web, not of the repo root.
  nodePaths: [path.join(root, 'apps/web/node_modules')],
});

if (result.outputFiles.length !== 1) {
  console.error(`expected one output file, got ${result.outputFiles.length}`);
  process.exit(1);
}
const built = Buffer.from(result.outputFiles[0].contents);

if (!check) {
  await writeFile(outfile, built);
  console.log(
    `wrote ${path.relative(root, outfile)} (${built.length} bytes, sha256 ${sha256(built)})`,
  );
} else {
  const committed = await readFile(outfile);
  if (built.equals(committed)) {
    console.log(
      `${path.relative(root, outfile)} matches tools/real-device/app.js (${built.length} bytes, sha256 ${sha256(built)})`,
    );
  } else {
    console.error('the served real-device bundle does not match its source.');
    console.error(`  committed: ${committed.length} bytes, sha256 ${sha256(committed)}`);
    console.error(`  rebuilt:   ${built.length} bytes, sha256 ${sha256(built)}`);
    console.error('run `pnpm build:real-device` and commit the result.');
    process.exit(1);
  }
}
