// Keeps state.json honest about what was published (order 083, item 4).
//
// A model can reach `status: "accepted"` in state.json and never appear in a file we ship:
// the acceptance was written, the upload was not. Eight rows were in that state on
// 18 Dec 2026 — three Audis, two Lamborghinis, a Renault, a Seat and a Wuling — and each
// one made the pipeline's "accepted" count look larger than the catalogue it produced.
//
// The published set is the only evidence that a model exists for a user: the asset manifest
// the web app serves, plus the 3D catalogue hosted in the dataset repo. A row that is
// accepted and in neither of those is flipped to rejected with a reason, so the count
// matches the files.
//
// Since order 097, "accepted and not published" has a second, legitimate cause: the publish
// list can hold a row out on purpose (the gate refused it, its body is flat, or it is waiting
// for a verdict). Those rows are accounted for by name in publish-set.json and are not lost
// uploads, so only a row that is in neither the published files nor the publish list is a
// defect. Flipping them to rejected would write "never published" over a model that shipped
// yesterday and may ship again tomorrow.
//
//   node data/3d-sourcing/reconcile-status.mjs           # report what would change
//   node data/3d-sourcing/reconcile-status.mjs --write   # apply it to state.json
//   node data/3d-sourcing/reconcile-status.mjs --check   # exit 1 if a row is out of step
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const STATE = path.join(ROOT, 'data/3d-sourcing/state.json');
const MANIFEST = path.join(ROOT, 'apps/web/public/models/asset_manifest.json');
const CATALOGUE = path.join(ROOT, 'apps/web/src/data/catalogue-3d.json');
const PUBLISH_SET = path.join(ROOT, 'data/3d-sourcing/publish-set.json');

const REASON = 'accepted but never published: no file in the asset manifest or the 3D catalogue';

/**
 * state.json's own formatting: two spaces, but a list of plain values stays on one line.
 * Re-serialising with JSON.stringify would expand every `"modelIds": ["x"]` and turn a
 * change of eight rows into three thousand lines of diff.
 */
function format(value, indent = '') {
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const oneLine = `[${value.map((item) => JSON.stringify(item)).join(', ')}]`;
    const plain = value.every((item) => item === null || typeof item !== 'object');
    if (plain && indent.length + oneLine.length <= 80) return oneLine;
    const rows = value.map((item) => inner + format(item, inner));
    return `[\n${rows.join(',\n')}\n${indent}]`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length === 0) return '{}';
    const rows = keys.map((key) => `${inner}${JSON.stringify(key)}: ${format(value[key], inner)}`);
    return `{\n${rows.join(',\n')}\n${indent}}`;
  }
  return JSON.stringify(value);
}

/**
 * The rows the publish list holds out on purpose, and why. A row here is not lost: it was
 * measured, it is in the manifest, and it is named in the one list that decides publication.
 * @returns {Map<string, string>} id -> the reason it is not published
 */
export function deliberatelyUnpublished(file = PUBLISH_SET) {
  const list = JSON.parse(fs.readFileSync(file, 'utf8'));
  const idOf = (entry) => (typeof entry === 'string' ? entry : entry?.id);
  const out = new Map();
  for (const entry of list.excluded ?? []) out.set(idOf(entry), 'refused by the gate');
  for (const entry of list.flat ?? []) out.set(idOf(entry), 'flat body (order 084)');
  for (const entry of list.readmittedPendingGate ?? [])
    out.set(idOf(entry), 'awaiting a gate verdict');
  return out;
}

/** Every model id a user can actually load. */
export function publishedIds() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const catalogue = JSON.parse(fs.readFileSync(CATALOGUE, 'utf8'));
  const ids = new Set();
  for (const asset of manifest.assets ?? []) ids.add(asset.id);
  for (const asset of catalogue.assets ?? []) ids.add(asset.id);
  return ids;
}

/**
 * The rows that claim acceptance without a file behind them.
 * @param {Record<string, any>} models state.json's models map
 * @param {Set<string>} published ids a user can load
 */
export function acceptedButUnpublished(models, published) {
  return Object.values(models)
    .filter((model) => model?.status === 'accepted' && !published.has(model.id))
    .map((model) => model.id)
    .sort();
}

/** Flip the rows in place and return the ids that changed. */
export function flip(models, published, today) {
  const changed = [];
  for (const id of acceptedButUnpublished(models, published)) {
    models[id].status = 'rejected';
    models[id].reason = REASON;
    models[id].reconciledAt = today;
    changed.push(id);
  }
  return changed;
}

if (import.meta.filename === process.argv[1]) {
  const args = new Set(process.argv.slice(2));
  const state = JSON.parse(fs.readFileSync(STATE, 'utf8'));
  const published = publishedIds();
  const accounted = deliberatelyUnpublished();
  const unpublished = acceptedButUnpublished(state.models, published);
  const stale = unpublished.filter((id) => !accounted.has(id));
  const held = unpublished.filter((id) => accounted.has(id));

  if (args.has('--check')) {
    if (stale.length > 0) {
      console.error(
        `${stale.length} accepted model(s) have no published file: ${stale.join(', ')}\n` +
          'Run: node data/3d-sourcing/reconcile-status.mjs --write',
      );
      process.exit(1);
    }
    console.log(
      `state.json is in step with the published catalogue (${published.size} ids)` +
        (held.length > 0 ? `; ${held.length} accepted model(s) held out by publish-set.json` : '') +
        '.',
    );
    process.exit(0);
  }

  if (stale.length === 0) {
    console.log('nothing to reconcile: every accepted model has a published file.');
    process.exit(0);
  }

  if (!args.has('--write')) {
    console.log(`${stale.length} row(s) would be flipped to rejected:\n  ${stale.join('\n  ')}`);
    console.log('\nNothing written. Add --write to apply.');
    process.exit(0);
  }

  const today = new Date().toISOString().slice(0, 10);
  const changed = flip(state.models, published, today);
  fs.writeFileSync(STATE, `${format(state)}\n`);
  console.log(`flipped ${changed.length} row(s) to rejected:\n  ${changed.join('\n  ')}`);
}
