/* Gate runner: applies the thresholds to one LOD of one or more models.
   Usage: node integrity-run.mjs <dir> <ids-file> <lod> [outfile] */
import fs from 'node:fs';
import { metrics } from './integrity.mjs';

const [dir, listFile, lod, outfile] = process.argv.slice(2);
const ids = fs
  .readFileSync(listFile, 'utf8')
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean);
const rows = [];
for (const id of ids) {
  const file = `${dir}/${id}.${lod}.glb`;
  try {
    const m = await metrics(file);
    /* the length axis is not always z: sort the three dimensions, then a broken model
       is one whose second-largest dimension rivals the longest (a blob, not a car) */
    const dims = [...m.bbox].sort((a, b) => b - a);
    const wl = dims[1] / Math.max(1e-9, dims[0]);
    const fails = [];
    if (wl > 0.62) fails.push('width');
    if (m.longEdges > 0.01) fails.push('longEdges');
    if (m.degenerate > 0.02) fails.push('degenerate');
    if (m.outliers > 0.02) fails.push('outliers');
    if ((m.boxHulls || []).length) fails.push('boxHull');
    rows.push({ id, lod, pass: fails.length === 0, fails, ...m });
  } catch (e) {
    rows.push({ id, lod, pass: false, fails: ['readError'], error: String(e).slice(0, 120) });
  }
}
if (outfile) fs.writeFileSync(outfile, JSON.stringify(rows, null, 1));
const failed = rows.filter((r) => !r.pass);
console.log(
  JSON.stringify({
    lod,
    checked: rows.length,
    pass: rows.length - failed.length,
    fail: failed.length,
    failedIds: failed.map((r) => ({ id: r.id, fails: r.fails, boxHulls: r.boxHulls ?? [] })),
  }),
);
