#!/usr/bin/env node
// META-010 section 1: the mandatory CI check on the prohibited-actions matrix.
// Fails when the two files disagree on row count, when a cell is empty, or when a
// row is missing (deletion leaves a gap in the id sequence; cancellation must be
// `superseded` with the superseding order and its date).
import { readFileSync } from 'node:fs';

const JSON_PATH = 'docs/governance/prohibited-actions-matrix.json';
const MD_PATH = 'docs/governance/prohibited-actions-matrix.md';
const COLUMNS = [
  'id',
  'actor',
  'action',
  'object',
  'context',
  'prohibition',
  'source',
  'exception',
  'exception_authorizer',
  'detection',
  'severity',
  'consequence',
  'status',
  'last_verified',
];
const errors = [];
const fail = (m) => errors.push(m);

const json = JSON.parse(readFileSync(JSON_PATH, 'utf8'));
const md = readFileSync(MD_PATH, 'utf8');
const lines = md.split('\n');

// 1. columns declared by the file are the fourteen the order fixes
const declared = json.columns ?? [];
if (declared.join(',') !== COLUMNS.join(','))
  fail(`columns differ from the order: ${declared.join(',')}`);

// 2. row counts of the two files are identical
const mdBans = lines.filter((l) => /^\| BAN-\d{3} \|/.test(l));
const mdPermitted = lines.filter((l) => /^\| MATRIX-CHECK-\d{4} \|/.test(l));
if (mdBans.length !== json.bans.length)
  fail(`BAN rows: md=${mdBans.length} json=${json.bans.length}`);
const permittedRows = json.checks.filter((c) => c.ruling === 'permitted');
if (mdPermitted.length !== permittedRows.length)
  fail(`permitted rows: md=${mdPermitted.length} json=${permittedRows.length}`);

// 3. every cell of every row is filled
for (const row of json.bans) {
  for (const c of COLUMNS) {
    const v = row[c];
    if (v === undefined || v === null || String(v).trim() === '')
      fail(`${row.id}: empty cell ${c}`);
  }
  const mdRow = mdBans.find((l) => l.startsWith(`| ${row.id} |`));
  if (!mdRow) fail(`${row.id}: missing from the markdown table`);
  else {
    const cells = mdRow
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim().replace(/\\\|/g, '|'));
    if (cells.length !== COLUMNS.length)
      fail(`${row.id}: markdown row has ${cells.length} cells, expected ${COLUMNS.length}`);
    else
      COLUMNS.forEach((c, i) => {
        if (cells[i] !== String(row[c]).replace(/\|/g, '\\|').trim())
          fail(`${row.id}: markdown and json disagree on ${c}`);
      });
  }
}

// 4. no row deleted: ids are contiguous from BAN-001
json.bans.forEach((row, i) => {
  const want = `BAN-${String(i + 1).padStart(3, '0')}`;
  if (row.id !== want)
    fail(
      `BAN id sequence broken at position ${i + 1}: found ${row.id}, expected ${want} (a row was deleted or inserted out of order)`,
    );
});

// 5. cancellation only by superseded + superseding order and date
for (const row of json.bans) {
  if (!['active', 'superseded'].includes(row.status))
    fail(`${row.id}: status must be active or superseded, found ${row.status}`);
  if (
    row.status === 'superseded' &&
    !/(META-\d{3}).*(\d{4}-\d{2}-\d{2})/.test(row.last_verified ?? '')
  ) {
    fail(
      `${row.id}: superseded without the superseding order number and its date in last_verified`,
    );
  }
  if (!['blocking', 'record'].includes(row.severity))
    fail(`${row.id}: severity must be blocking or record, found ${row.severity}`);
}

// 6. the 600 combinations are all present, contiguous, and each has a ruling
const { actors, actions, objects } = json.grid ?? {};
if (!actors || !actions || !objects) fail('grid (actors/actions/objects) missing from the json');
const expected = (actors ?? []).length * (actions ?? []).length * (objects ?? []).length;
if (json.checks.length !== expected) fail(`checks: ${json.checks.length}, expected ${expected}`);
json.checks.forEach((c, i) => {
  const want = `MATRIX-CHECK-${String(i + 1).padStart(4, '0')}`;
  if (c.id !== want)
    fail(`check id sequence broken at position ${i + 1}: found ${c.id}, expected ${want}`);
  if (!['prohibited', 'permitted'].includes(c.ruling))
    fail(`${c.id}: ruling must be prohibited or permitted, found ${c.ruling}`);
  if (c.ruling === 'prohibited' && !c.ban_id) fail(`${c.id}: prohibited with no BAN row`);
  if (c.ruling === 'permitted' && !String(c.basis ?? '').trim())
    fail(`${c.id}: permitted with no basis of permission`);
});

// 7. every combination of the grid appears exactly once
const seen = new Set();
for (const c of json.checks) {
  const key = `${c.actor}|${c.action}|${c.object}`;
  if (seen.has(key)) fail(`combination repeated: ${key}`);
  seen.add(key);
}
for (const a of actors ?? [])
  for (const act of actions ?? [])
    for (const o of objects ?? []) {
      if (!seen.has(`${a}|${act}|${o}`)) fail(`combination with no ruling: ${a}|${act}|${o}`);
    }

// 8. every prohibited combination points at a row that exists, and every row is referenced
const banIds = new Set(json.bans.map((b) => b.id));
const referenced = new Set();
for (const c of json.checks) {
  if (c.ruling !== 'prohibited') continue;
  if (!banIds.has(c.ban_id)) fail(`${c.id}: points at missing row ${c.ban_id}`);
  referenced.add(c.ban_id);
}
for (const b of json.bans) {
  if (!['order', 'derived'].includes(b.origin))
    fail(`${b.id}: origin must be order or derived, found ${b.origin}`);
  if (b.origin === 'derived' && !referenced.has(b.id))
    fail(`${b.id}: derived row that no combination points at`);
}

// 9. the two files carry the same content: every id of either file is in both
const mdIds = new Set([...mdBans, ...mdPermitted].map((l) => l.split('|')[1].trim()));
for (const id of [...banIds, ...permittedRows.map((c) => c.id)]) {
  if (!mdIds.has(id)) fail(`${id}: present in json, missing from markdown`);
}

// 10. counts declared by the file match what is in it
const n = json.counts ?? {};
if (n.bans !== json.bans.length) fail(`counts.bans=${n.bans} but ${json.bans.length} rows`);
if (n.checks !== json.checks.length)
  fail(`counts.checks=${n.checks} but ${json.checks.length} rows`);
if (n.permitted !== permittedRows.length)
  fail(`counts.permitted=${n.permitted} but ${permittedRows.length} rows`);

if (errors.length) {
  console.error(`prohibited-actions matrix: ${errors.length} problem(s)`);
  for (const e of errors.slice(0, 40)) console.error(` - ${e}`);
  if (errors.length > 40) console.error(` ... and ${errors.length - 40} more`);
  process.exit(1);
}
console.log(
  `prohibited-actions matrix: OK — ${json.bans.length} BAN rows (${json.counts.base_bans} base + ${json.counts.derived_bans} derived), ${json.checks.length} combinations all ruled (${json.counts.prohibited} prohibited, ${json.counts.permitted} permitted), every cell filled, no row deleted.`,
);
