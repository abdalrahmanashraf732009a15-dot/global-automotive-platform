import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from './migrate.js';
import { createScratchDb } from './scratch-db.js';
import { seed } from './seed.js';
import { readRegistry } from './image-registry.js';

const db = await createScratchDb('gap_seed');

/**
 * The seed has two entry points: the exported seed(url) function and the CLI at
 * src/seed.ts, which guards itself with `import.meta.url === file://${process.argv[1]}`.
 * The function path is what this file used to test on its own, so a broken CLI guard
 * (PR #55) passed CI green while `pnpm db:seed` seeded nothing. Both are exercised here.
 * The CLI is spawned by absolute path, which is the one form the guard accepts.
 */
const seedCli = fileURLToPath(new URL('./seed.ts', import.meta.url));
const tsxBin = fileURLToPath(new URL('../node_modules/.bin/tsx', import.meta.url));
function runSeedCli(url: string): string {
  return execFileSync(tsxBin, [seedCli], {
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: url },
  });
}

let ok = false;
try {
  await migrate(db.url, 'up');
  const c = new pg.Client({ connectionString: db.url });
  await c.connect();
  const q = async (sql: string) => (await c.query(sql)).rows;
  const checks: [string, boolean][] = [];

  // 1. the CLI entry point, on an empty migrated database
  const cliOut = runSeedCli(db.url);
  checks.push([
    'the seed CLI seeds a fresh database when invoked by absolute path',
    /seeded vehicles: 5/.test(cliOut),
  ]);
  const vc0 = await q('SELECT count(*)::int n FROM vehicle_configurations');
  checks.push([`the CLI run left exactly 5 configurations (got ${vc0[0].n})`, vc0[0].n === 5]);

  // 2. the function entry point on an already seeded database: it must skip, and say so
  await seed(db.url);
  const skipOut = runSeedCli(db.url);
  checks.push(['a second CLI run reports the skip', /seed skipped/.test(skipOut)]);

  const vc = await q('SELECT count(*)::int n FROM vehicle_configurations');
  checks.push([`exactly 5 vehicle configurations (got ${vc[0].n})`, vc[0].n === 5]);
  const nosrc = await q(
    `SELECT count(*)::int n FROM vehicle_configurations vc LEFT JOIN data_sources s ON s.id=vc.source_id WHERE s.url IS NULL OR s.url !~ '^https://'`,
  );
  checks.push(['every vehicle has an https source', nosrc[0].n === 0]);
  const unver = await q(
    `SELECT count(*)::int n FROM vehicle_configurations WHERE verification_status <> 'unverified'`,
  );
  checks.push(['every vehicle is unverified until a check is recorded', unver[0].n === 0]);
  const lvl = await q(
    'SELECT count(*)::int n FROM vehicle_configurations WHERE content_level <> 1',
  );
  checks.push(['all content levels are 1 (no licensed media exists yet)', lvl[0].n === 0]);
  /* Order 027: the seed writes one `media_assets` row per asset record in the
     display registry, so the pictures' state lives in the database. It still
     writes no vehicle image, 3D model or 3D asset: the catalogue ships no
     licensed photograph, and a seed that wrote one would publish it. */
  const media = await q(
    `SELECT (SELECT count(*) FROM media_assets)::int AS assets,
            (SELECT count(*) FROM vehicle_images)::int AS images,
            (SELECT count(*) FROM vehicle_3d_models)::int AS models,
            (SELECT count(*) FROM assets_3d)::int AS assets3d`,
  );
  checks.push([
    `the seed writes one picture row per asset record (${media[0].assets} = ${readRegistry().assets.length})`,
    media[0].assets === readRegistry().assets.length,
  ]);
  checks.push([
    'no vehicle image, 3D model or 3D asset rows exist',
    media[0].images === 0 && media[0].models === 0 && media[0].assets3d === 0,
  ]);
  const viol = await q('SELECT count(*)::int n FROM v_content_level_violations');
  checks.push(['v_content_level_violations is empty', viol[0].n === 0]);

  /* WP17 (0015): the ten companies of scripts/company/company-registry.ts, and
     every message docs/reports/contact-log.json records - the eleven that went out
     on 2026-12-08 and the one reply - are in the database. A company with no touch
     would be a row the outreach record does not reach, and the requirement is that
     the ten are connected to it. No follow-up is seeded: no one has decided how
     long to wait, so the queue is empty because it is empty. */
  const outreach = await q(
    `SELECT (SELECT count(*) FROM companies)::int AS companies,
            (SELECT count(*) FROM company_outreach WHERE kind = 'touch')::int AS touches,
            (SELECT count(*) FROM company_outreach WHERE kind = 'follow_up')::int AS follow_ups,
            (SELECT count(*) FROM companies c
              WHERE NOT EXISTS (SELECT 1 FROM company_outreach o WHERE o.company_id = c.id))::int
              AS without_outreach`,
  );
  checks.push([
    `ten companies are seeded (got ${outreach[0].companies})`,
    outreach[0].companies === 10,
  ]);
  checks.push([
    `every company is connected to the outreach record (${outreach[0].without_outreach} without a touch)`,
    outreach[0].without_outreach === 0,
  ]);
  checks.push([
    `twelve touches: the eleven messages and the one reply (got ${outreach[0].touches})`,
    outreach[0].touches === 12,
  ]);
  checks.push([
    `no follow-up is seeded, because no one has decided the wait (got ${outreach[0].follow_ups})`,
    outreach[0].follow_ups === 0,
  ]);
  const mercedes = await q(
    `SELECT data_rights, image_rights, model_3d_rights, outreach_status FROM companies WHERE id = 'mercedes-benz'`,
  );
  checks.push([
    'Mercedes-Benz keeps its descriptive data and its refused images, as the 2026-12-09 answer decided',
    mercedes[0]?.data_rights === 'allowed' &&
      mercedes[0]?.image_rights === 'rejected' &&
      mercedes[0]?.model_3d_rights === 'rejected' &&
      mercedes[0]?.outreach_status === 'rejected',
  ]);
  checks.push([
    'the seed CLI reports the companies it wrote',
    /seeded companies: 10/.test(cliOut) && /recorded outreach touches: 12/.test(cliOut),
  ]);

  // 3. provenance beyond the configuration row
  const deepSrc = await q(
    `SELECT
       (SELECT count(*) FROM engine_configurations ec LEFT JOIN data_sources s ON s.id = ec.source_id
         WHERE s.url IS NULL OR s.url !~ '^https://')::int
     + (SELECT count(*) FROM dimensions d LEFT JOIN data_sources s ON s.id = d.source_id
         WHERE s.url IS NULL OR s.url !~ '^https://')::int AS n`,
  );
  checks.push([
    'engine configurations and dimensions both cite an https source',
    deepSrc[0].n === 0,
  ]);

  // 4. at most one default configuration per trim
  const dupDefault = await q(
    'SELECT count(*)::int n FROM (SELECT trim_id FROM vehicle_configurations WHERE is_default GROUP BY 1 HAVING count(*) > 1) d',
  );
  checks.push(['no trim has more than one default configuration', dupDefault[0].n === 0]);

  const again = await seed(db.url);
  const vc2 = await q('SELECT count(*)::int n FROM vehicle_configurations');
  checks.push([
    `re-running the seed adds nothing (${again.vehicles}, ${vc2[0].n})`,
    vc2[0].n === 5,
  ]);
  const outreachAgain = await q(
    `SELECT (SELECT count(*) FROM companies)::int AS companies,
            (SELECT count(*) FROM company_outreach)::int AS rows`,
  );
  checks.push([
    `re-running the seed adds no company and no touch (${outreachAgain[0].companies}, ${outreachAgain[0].rows})`,
    outreachAgain[0].companies === 10 && outreachAgain[0].rows === 12,
  ]);

  // 5. documented behaviour, so it cannot change silently: the seed does not repair a gap.
  //    The skip guard is "any row exists", so a hand-deleted configuration stays deleted.
  await c.query(
    `DELETE FROM vehicle_specifications WHERE vehicle_configuration_id IN (SELECT id FROM vehicle_configurations ORDER BY id LIMIT 1)`,
  );
  await c.query(
    `DELETE FROM dimensions WHERE vehicle_configuration_id IN (SELECT id FROM vehicle_configurations ORDER BY id LIMIT 1)`,
  );
  await c.query(
    `DELETE FROM vehicle_configurations WHERE id IN (SELECT id FROM vehicle_configurations ORDER BY id LIMIT 1)`,
  );
  const gapOut = runSeedCli(db.url);
  const vc3 = await q('SELECT count(*)::int n FROM vehicle_configurations');
  checks.push([
    `a deleted configuration is not restored by re-seeding, and the run says it skipped (got ${vc3[0].n})`,
    vc3[0].n === 4 && /seed skipped/.test(gapOut),
  ]);

  await c.end();
  for (const [name, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
  ok = checks.every(([, p]) => p);
} finally {
  await db.drop();
}
process.exit(ok ? 0 : 1);
