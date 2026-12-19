#!/usr/bin/env node
/**
 * Runs the interior verdict over an external model corpus.
 *
 * The models are not in this repo: they live in a public dataset, so the tree comes from
 * the dataset's own API and each file is read with a Range request for its head (the JSON
 * chunk). Nothing is downloaded whole and nothing is written into the tree.
 *
 * Usage:
 *   node tools/3d/inspect-corpus.mjs --repo Abdalrahman73/vision-3d-catalogue \
 *     --out /tmp/interior.json [--lod high|medium|low] [--limit N] [--concurrency 6]
 */
import { writeFileSync } from 'node:fs';
import { inspectUrl } from './inspect-glb.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};

const repo = arg('repo', 'Abdalrahman73/vision-3d-catalogue');
const out = arg('out', '/tmp/interior.json');
const lod = arg('lod', 'high');
const limit = Number(arg('limit', '0'));
const concurrency = Number(arg('concurrency', '6'));

const api = `https://huggingface.co/api/datasets/${repo}/tree/main/models?recursive=true`;
const tree = await (await fetch(api)).json();
let files = tree
  .filter((f) => f.path.endsWith(`.${lod}.glb`))
  .map((f) => ({
    path: f.path,
    bytes: f.lfs?.size ?? f.size,
    url: `https://huggingface.co/datasets/${repo}/resolve/main/${f.path}`,
  }))
  .sort((a, b) => a.path.localeCompare(b.path));
if (limit) files = files.slice(0, limit);
console.log(`corpus: ${files.length} files at ${lod} LOD`);

const results = [];
let next = 0;
async function worker() {
  while (next < files.length) {
    const i = next++;
    const f = files[i];
    try {
      const r = await inspectUrl(f.url);
      results[i] = {
        model: f.path.split('/').pop().replace(`.${lod}.glb`, ''),
        file: f.path,
        bytes: f.bytes,
        interior: r.interior,
        reason: r.reason,
        primitives: r.evidence?.primitives ?? null,
        cabinPrimitives: r.evidence?.cabinPrimitives ?? null,
        cabinTriangles: r.evidence?.cabinTriangles ?? null,
        meshes: r.meshes,
        materials: r.materials,
        textures: r.textures,
      };
    } catch (e) {
      results[i] = {
        model: f.path.split('/').pop().replace(`.${lod}.glb`, ''),
        file: f.path,
        bytes: f.bytes,
        interior: 'unverifiable',
        reason: `cannot be read: ${e.message}`,
      };
    }
    if ((i + 1) % 20 === 0) console.log(`  ${i + 1}/${files.length}`);
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));

const tally = results.reduce((acc, r) => ((acc[r.interior] = (acc[r.interior] ?? 0) + 1), acc), {});
writeFileSync(
  out,
  JSON.stringify({ repo, lod, measuredAt: new Date().toISOString(), tally, results }, null, 1),
);
console.log(JSON.stringify(tally));
console.log(`wrote ${out}`);
