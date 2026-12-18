// Egypt-first ordering for the download queue: the ranked Egypt demand list decides who goes first.
import fs from 'node:fs';
const egypt = JSON.parse(fs.readFileSync('/home/sandbox/work/3d/egypt-demand.json', 'utf8')).models;
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const egRank = new Map();
for (const m of egypt) {
  const key = `${norm(m.make)}|${norm(m.model)}`;
  if (!egRank.has(key)) egRank.set(key, m.rank);
}
function lookup(car) {
  const name = norm(car);
  for (const [key, rank] of egRank) {
    const [make, model] = key.split('|');
    if (name.startsWith(make) && name.includes(model)) return rank;
  }
  return null;
}
const state = JSON.parse(fs.readFileSync('/home/sandbox/work/3d/state.json', 'utf8'));
let matched = 0;
for (const m of Object.values(state.models)) {
  const r = lookup(m.car);
  m.egyptRank = r;
  m.prio = r ? r : 1000 + (m.rank || 500);
  if (r) matched++;
}
fs.writeFileSync('/home/sandbox/work/3d/state.json', JSON.stringify(state));
const cars = JSON.parse(fs.readFileSync('/home/sandbox/work/3d/cars.json', 'utf8'));
let carMatch = 0;
for (const c of cars) {
  const r = lookup(c.car);
  c.egyptRank = r;
  if (r) carMatch++;
}
fs.writeFileSync('/home/sandbox/work/3d/cars.json', JSON.stringify(cars, null, 1));
console.log(
  JSON.stringify({
    egypt_rows: egypt.length,
    models_matched: matched,
    cars_matched: carMatch,
    cars: cars.length,
  }),
);
