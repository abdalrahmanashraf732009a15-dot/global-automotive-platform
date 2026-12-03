import pg from 'pg';
import { migrate } from './migrate.js';
import { createScratchDb } from './scratch-db.js';
import { seed } from './seed.js';

const db = await createScratchDb('gap_seed');
let ok = false;
try {
  await migrate(db.url, 'up');
  await seed(db.url);
  const c = new pg.Client({ connectionString: db.url });
  await c.connect();
  const q = async (sql: string) => (await c.query(sql)).rows;
  const checks: [string, boolean][] = [];
  const vc = await q('SELECT count(*)::int n FROM vehicle_configurations');
  checks.push([`exactly 5 vehicle configurations (got ${vc[0].n})`, vc[0].n === 5]);
  const nosrc = await q(
    `SELECT count(*)::int n FROM vehicle_configurations vc LEFT JOIN data_sources s ON s.id=vc.source_id WHERE s.url IS NULL OR s.url !~ '^https://'`,
  );
  checks.push(['every vehicle has an https source', nosrc[0].n === 0]);
  const unver = await q(
    `SELECT count(*)::int n FROM vehicle_configurations WHERE verification_status <> 'verified'`,
  );
  checks.push(['every vehicle is marked verified', unver[0].n === 0]);
  const lvl = await q(
    'SELECT count(*)::int n FROM vehicle_configurations WHERE content_level <> 1',
  );
  checks.push(['all content levels are 1 (no licensed media exists yet)', lvl[0].n === 0]);
  const media = await q(
    `SELECT (SELECT count(*) FROM media_assets)::int + (SELECT count(*) FROM vehicle_images)::int + (SELECT count(*) FROM vehicle_3d_models)::int + (SELECT count(*) FROM assets_3d)::int AS n`,
  );
  checks.push(['no media, image or 3D rows exist', media[0].n === 0]);
  const viol = await q('SELECT count(*)::int n FROM v_content_level_violations');
  checks.push(['v_content_level_violations is empty', viol[0].n === 0]);
  const again = await seed(db.url);
  const vc2 = await q('SELECT count(*)::int n FROM vehicle_configurations');
  checks.push([
    `re-running the seed adds nothing (${again.vehicles}, ${vc2[0].n})`,
    vc2[0].n === 5,
  ]);
  await c.end();
  for (const [name, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
  ok = checks.every(([, p]) => p);
} finally {
  await db.drop();
}
process.exit(ok ? 0 : 1);
