/**
 * The display gate, checked in the repository (order 018, 2026-12-14).
 *
 * A picture may be displayed only under one of seven licences — CC0, CC-BY,
 * Pexels License, Unsplash License, OWNER-GENERATED, PROJECT-GENERATED or
 * PUBLIC-DOMAIN — on an approved licence, with a verifier, a date and a reason
 * that names the licence. That rule lives in three places:
 *
 *   - the database: `trg_media_display_guard` (migration 0019) refuses the row;
 *   - the page: `apps/web/src/lib/image-display.ts` fails closed at build time;
 *   - here: the registry the page reads and the records the repository keeps
 *     are compared, so neither can be edited into disagreement.
 *
 * Fails (exit 1) when:
 *   - a registry entry says displayed and is not backed by one of the seven;
 *   - the registry and docs/licenses/images.json do not name the same assets;
 *   - the registry's allowed list is not exactly the seven.
 *
 *   pnpm check:image-licences
 *   pnpm check:image-licences --json
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../', import.meta.url).pathname;
const SEVEN = [
  'CC0',
  'CC-BY',
  'Pexels License',
  'Unsplash License',
  'OWNER-GENERATED',
  'PROJECT-GENERATED',
  'PUBLIC-DOMAIN',
];

function family(type: string | null | undefined): string | null {
  if (!type) return null;
  const t = type.trim().toLowerCase();
  if (/^cc0([-. ]?\d+(\.\d+)?)?$/.test(t)) return 'CC0';
  if (/^cc-by([-. ]?\d+(\.\d+)?)?$/.test(t)) return 'CC-BY';
  if (['pexels license', 'pexels licence', 'pexels'].includes(t)) return 'Pexels License';
  if (['unsplash license', 'unsplash licence', 'unsplash'].includes(t)) return 'Unsplash License';
  if (['owner-generated', 'owner generated'].includes(t)) return 'OWNER-GENERATED';
  if (['project-generated', 'project generated'].includes(t)) return 'PROJECT-GENERATED';
  if (['public-domain', 'public domain', 'public-domain-us-government'].includes(t))
    return 'PUBLIC-DOMAIN';
  return null;
}

type Entry = {
  id: string;
  display_status: string;
  licence: string | null;
  reason: string | null;
  verified_by: string | null;
  verified_at: string | null;
};

const registry = JSON.parse(
  readFileSync(join(ROOT, 'apps/web/src/data/image-display.json'), 'utf8'),
) as {
  allowed_licences: string[];
  assets: Entry[];
};
const records = JSON.parse(readFileSync(join(ROOT, 'docs/licenses/images.json'), 'utf8')) as {
  assets: { id: string }[];
};

const violations: string[] = [];

const allowed = [...registry.allowed_licences].sort();
if (JSON.stringify(allowed) !== JSON.stringify([...SEVEN].sort())) {
  violations.push(
    `allowed_licences is ${JSON.stringify(registry.allowed_licences)}, expected exactly ${JSON.stringify(SEVEN)}`,
  );
}

const registryIds = new Set(registry.assets.map((a) => a.id));
for (const record of records.assets) {
  if (!registryIds.has(record.id))
    violations.push(`docs/licenses/images.json record ${record.id} has no display entry`);
}
const recordIds = new Set(records.assets.map((a) => a.id));
for (const entry of registry.assets) {
  if (!recordIds.has(entry.id)) violations.push(`display entry ${entry.id} has no licence record`);
}

const displayed = registry.assets.filter((a) => a.display_status === 'displayed');
for (const entry of displayed) {
  const lic = family(entry.licence);
  if (!lic)
    violations.push(
      `${entry.id} is displayed under ${entry.licence ?? 'no licence'}, which is not one of the seven`,
    );
  if (!entry.verified_by || !entry.verified_at)
    violations.push(`${entry.id} is displayed with no verifier or date`);
  if (!entry.reason || (lic && !entry.reason.toLowerCase().includes(lic.toLowerCase()))) {
    violations.push(`${entry.id} is displayed with a reason that does not name its licence`);
  }
}
for (const entry of registry.assets) {
  if (!['displayed', 'not_displayed'].includes(entry.display_status)) {
    violations.push(
      `${entry.id} has display_status ${entry.display_status}, which is neither displayed nor not_displayed`,
    );
  }
}

const summary = {
  allowed_licences: registry.allowed_licences,
  entries: registry.assets.length,
  displayed: displayed.length,
  not_displayed: registry.assets.length - displayed.length,
  violations,
};

if (process.argv.includes('--json')) console.log(JSON.stringify(summary, null, 2));
else {
  console.log(
    `display registry: ${summary.entries} assets · ${summary.displayed} displayed · ${summary.not_displayed} not_displayed`,
  );
  for (const entry of registry.assets)
    console.log(
      `  ${entry.display_status.padEnd(13)} ${entry.id} (${entry.licence ?? 'no licence'})`,
    );
}
if (violations.length) {
  for (const v of violations) console.log(`VIOLATION: ${v}`);
  console.log(`IMAGE LICENCE COMPLIANCE: FAIL — ${violations.length} violation(s)`);
  process.exit(1);
}
console.log(
  'IMAGE LICENCE COMPLIANCE: PASS — every displayed picture is one of the seven, and registry and records agree',
);
