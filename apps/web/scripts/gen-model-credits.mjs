#!/usr/bin/env node
/*
 * Generates the 3D licence register (`docs/licenses/3d-models.json`) from the catalogue
 * (order 073). Run it after the catalogue changes; `--check` fails when the register on
 * disk is not what the catalogue produces.
 *
 *   node apps/web/scripts/gen-model-credits.mjs [--check]
 *
 * Why it exists: the viewer offers every vehicle in the manifest, and a model shown
 * without its credit breaks the licence it is published under. The register had records
 * for the studio's own models and nothing for the 101 catalogue cars, so 101 models were
 * served uncredited while `model-credit.test.ts` (order 068 §6) had nothing to check.
 *
 * The generator does not trust the catalogue. It refuses to write a register at all when
 * a record would be a guess, and names the model that failed:
 *
 *   - `license_type`, `license_url` and `attribution` must be present on every vehicle;
 *   - the type must be one the 3D policy allows (CC0, CC-BY, CC-BY-SA — `license-policy-3d.json`);
 *   - a type that asks for attribution (CC-BY, CC-BY-SA) must carry attribution text that
 *     is real, not a placeholder;
 *   - `license_commercial_use` must be true, `source.author` must name someone, and the
 *     licence URL must be http(s);
 *   - `sha256` is carried through when the catalogue has one, so the record identifies the
 *     bytes it is about.
 *
 * Records already in the register and not derived from the catalogue (the studio's own
 * models, wheels, HDRIs, fonts, the sketchfab spares) are preserved exactly as they are.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const CATALOGUE = join(ROOT, 'apps/web/src/data/catalogue-3d.json');
const REGISTER = join(ROOT, 'docs/licenses/3d-models.json');
const POLICY = join(ROOT, 'tools/licenses/license-policy-3d.json');

/** The catalogue's own type names, mapped to the SPDX name the register records. */
const TYPE_TO_SPDX = {
  cc0: 'CC0-1.0',
  'cc-by': 'CC-BY-4.0',
  'cc-by-sa': 'CC-BY-SA-4.0',
};

/** Types that require attribution to be shown with the work. */
const ATTRIBUTION_REQUIRED = new Set(['CC-BY-4.0', 'CC-BY-SA-4.0']);

const PLACEHOLDER = /\b(TBD|TODO|unknown|placeholder|n\/a|none|see source)\b/i;

function fail(problems) {
  console.error(
    `gen-model-credits: refusing to write the register — ${problems.length} problem(s):`,
  );
  for (const p of problems) console.error(`  - ${p}`);
  process.exitCode = 1;
}

function main() {
  const check = process.argv.includes('--check');
  const catalogue = JSON.parse(readFileSync(CATALOGUE, 'utf8'));
  const policy = JSON.parse(readFileSync(POLICY, 'utf8'));
  const register = JSON.parse(readFileSync(REGISTER, 'utf8'));

  const scope = policy.scopes?.models3d;
  const allowed = new Set(
    (Array.isArray(scope) ? scope : (scope?.allowed ?? [])).map((s) => String(s).toUpperCase()),
  );

  const vehicles = (catalogue.assets ?? []).filter((a) => a.kind === 'vehicle');
  if (vehicles.length === 0) return fail(['the catalogue lists no vehicle']);

  const problems = [];
  const generated = [];

  for (const a of vehicles) {
    const id = a.id;
    const type = String(a.license_type ?? '').toLowerCase();
    const spdx = TYPE_TO_SPDX[type];
    const source = a.source ?? {};
    const attribution = String(a.attribution ?? '').trim();

    if (!type) problems.push(`${id}: no license_type`);
    else if (!spdx)
      problems.push(`${id}: license_type "${a.license_type}" is not one of CC0, CC-BY, CC-BY-SA`);
    if (spdx && allowed.size > 0 && !allowed.has(spdx.toUpperCase()))
      problems.push(`${id}: ${spdx} is not allowed for 3D by license-policy-3d.json`);
    if (!a.license_url) problems.push(`${id}: no license_url`);
    else if (!/^https?:\/\//i.test(a.license_url))
      problems.push(`${id}: license_url is not http(s)`);
    if (!attribution) problems.push(`${id}: no attribution text`);
    else if (PLACEHOLDER.test(attribution)) problems.push(`${id}: attribution is a placeholder`);
    if (a.license_commercial_use !== true)
      problems.push(
        `${id}: commercial use is not allowed (license_commercial_use = ${a.license_commercial_use})`,
      );
    if (!source.author) problems.push(`${id}: source.author is empty`);
    if (!source.url) problems.push(`${id}: source.url is empty`);
    if (spdx && ATTRIBUTION_REQUIRED.has(spdx) && !attribution)
      problems.push(`${id}: ${spdx} requires attribution and none is recorded`);

    const lods = Array.isArray(a.lods) ? a.lods : [];
    const files = [
      ...lods.map((l) => l?.file).filter((f) => typeof f === 'string'),
      ...(a.full?.file ? [a.full.file] : []),
    ];
    if (files.length === 0)
      problems.push(`${id}: lists no model file, so the licence gate cannot scope it`);

    generated.push({
      id,
      title: source.name ?? a.car ?? id,
      author: source.author ?? '',
      authorUrl: source.author ? `https://sketchfab.com/${source.author}` : null,
      sourceUrl: source.url ?? null,
      license: spdx ?? String(a.license_type ?? ''),
      licenseType: spdx ?? String(a.license_type ?? ''),
      licenseUrl: a.license_url ?? null,
      commercialUseAllowed: a.license_commercial_use === true,
      attributionRequired: spdx ? ATTRIBUTION_REQUIRED.has(spdx) : true,
      attributionText: attribution,
      /* The gate decides the scope of a record from the files it lists: a record with no
         model file is read as a picture, where CC-BY-SA is refused. These models are served
         from the dataset repo, not from the repository, so they are `remoteFiles`: they scope
         the record as 3D and are not expected on disk. */
      /* Stated, not inferred: the validator reads this before it looks at the file list. */
      license_scope: '3d',
      remoteFiles: files,
      ...((a.full?.sha256 ?? a.sha256) ? { sha256: a.full?.sha256 ?? a.sha256 } : {}),
    });
  }

  if (problems.length > 0) return fail(problems);

  /* Everything the catalogue does not produce keeps its record verbatim: the studio's own
     models, the wheels, the HDRIs, the fonts and the sketchfab spares. */
  const generatedIds = new Set(generated.map((g) => g.id));
  const preserved = (register.assets ?? []).filter((a) => !generatedIds.has(a.id));
  const next = {
    ...register,
    note:
      'Licence records for every 3D asset the studio serves. The 101 catalogue cars are generated ' +
      'from apps/web/src/data/catalogue-3d.json by `node apps/web/scripts/gen-model-credits.mjs` ' +
      "(order 073); the studio's own models, wheels, HDRIs, fonts and the sketchfab spares are " +
      'hand-recorded and preserved. Allowed types are CC0, CC-BY and CC-BY-SA ' +
      '(tools/licenses/license-policy-3d.json).',
    assets: [...preserved, ...generated],
  };

  const text = `${JSON.stringify(next, null, 2)}\n`;
  if (check) {
    /* Compare the records, not the bytes: the file is formatted by prettier, and a
       formatting difference is not drift. */
    const current = JSON.parse(readFileSync(REGISTER, 'utf8'));
    if (JSON.stringify(current) !== JSON.stringify(next)) {
      console.error(
        `gen-model-credits: the register is out of date — ${generated.length} catalogue models, ` +
          `${preserved.length} preserved records. Run it without --check.`,
      );
      process.exitCode = 1;
      return;
    }
    console.log(
      `the register matches the catalogue: ${generated.length} catalogue models · ${preserved.length} preserved records`,
    );
    return;
  }

  writeFileSync(REGISTER, text);
  console.log(
    `wrote ${REGISTER}: ${generated.length} catalogue models · ${preserved.length} preserved records`,
  );
}

main();
