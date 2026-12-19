#!/usr/bin/env node
/**
 * Removes credential-bearing links from an existing asset-sourcing state file.
 *
 *   node scripts/3d-sourcing/sanitise-state.mjs <state.json>           # report only
 *   node scripts/3d-sourcing/sanitise-state.mjs <state.json> --write   # apply
 *
 * What it does:
 *   - drops `url` from every `cars.<carId>.sizes.<uid>` entry (the uid is the key, so
 *     nothing is lost — that is the provider's asset id);
 *   - anywhere else in the document, replaces a signed URL with its scheme+host+path;
 *   - refuses to write if any signed URL survives.
 *
 * It prints counts only. It never prints a URL, a signature or a token.
 */

import fs from 'node:fs';
import { findSignedUrls, stripQuery } from './state.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const write = args.includes('--write');

if (!file) {
  console.error('usage: sanitise-state.mjs <state.json> [--write]');
  process.exit(2);
}

const raw = fs.readFileSync(file, 'utf8');
const state = JSON.parse(raw);
const before = findSignedUrls(state).length;

let droppedUrlFields = 0;
const touchedCars = new Set();

for (const [carId, car] of Object.entries(state.cars || {})) {
  const sizes = car?.sizes;
  if (!sizes || typeof sizes !== 'object') continue;
  for (const [uid, entry] of Object.entries(sizes)) {
    if (typeof entry === 'string') {
      // A bare URL instead of a measurement record: keep the uid, drop the value.
      sizes[uid] = {};
      droppedUrlFields += 1;
      touchedCars.add(carId);
      continue;
    }
    if (entry && typeof entry === 'object' && 'url' in entry) {
      delete entry.url;
      droppedUrlFields += 1;
      touchedCars.add(carId);
    }
  }
}

let canonicalised = 0;
function walk(value) {
  if (typeof value === 'string') {
    if (findSignedUrls(value).length) {
      canonicalised += 1;
      return stripQuery(value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) value[i] = walk(value[i]);
    return value;
  }
  if (value && typeof value === 'object') {
    for (const k of Object.keys(value)) value[k] = walk(value[k]);
  }
  return value;
}

const body = walk(state);
const after = findSignedUrls(body);

console.log(`signed URLs before: ${before}`);
console.log(`url fields dropped from sizes: ${droppedUrlFields} across ${touchedCars.size} car(s)`);
console.log(`other signed URLs canonicalised: ${canonicalised}`);
console.log(`signed URLs after: ${after.length}`);

if (after.length) {
  console.error(`refusing to write: ${after.length} signed URL(s) survived (first at ${after[0]})`);
  process.exit(1);
}

if (!write) {
  console.log('report only. Add --write to apply.');
  process.exit(0);
}

const tmp = `${file}.tmp`;
fs.writeFileSync(tmp, `${JSON.stringify(body, null, 1)}\n`);
fs.renameSync(tmp, file);
console.log(`written: ${file} (${raw.length} -> ${fs.statSync(file).size} bytes)`);
