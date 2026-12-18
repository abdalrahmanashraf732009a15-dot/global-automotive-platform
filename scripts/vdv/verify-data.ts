import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { format } from 'prettier';
import { isEntrypoint, projectRoot, type ReadQuery, withCatalogSnapshot } from './catalog-db';
import { VdvEngine } from './verify-engine';

const verifiableTables = [
  'asset_licenses',
  'compatibility_records',
  'dimensions',
  'engine_configurations',
  'vehicle_configurations',
  'vehicle_slot_options',
  'vehicle_specifications',
] as const;
const otherCatalogueTables = [
  'brands',
  'data_sources',
  'drivetrains',
  'engines',
  'generations',
  'markets',
  'media_assets',
  'production_years',
  'transmissions',
  'trims',
  'vehicle_images',
  'vehicle_models',
] as const;

interface Counts {
  total: string;
  verified: string;
  unreviewedLegacy: string;
  inReview: string;
  unverified: string;
  rejected: string;
  deprecated: string;
  noConfidence: string;
}
interface LowConfidence {
  record_id: string;
  confidence_level: number;
  at: string;
}
interface Sample extends Record<'id' | 'brand' | 'model' | 'market' | 'trim' | 'status', string> {
  year: number | null;
}

const escapeCell = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('|', '&#124;')
    .replace(/[\r\n]/g, ' ');

export async function buildReport(query: ReadQuery): Promise<string> {
  const lines = [
    '# Data Verification Report',
    '',
    'Read-only snapshot of the database supplied by the operator.',
    '',
    '## Per-table counts',
    '',
    '| Table | Total | Verified with attribution | Verified without attribution (legacy) | In review | Unverified | Rejected | Deprecated | No recorded confidence | Latest confidence <50 |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];
  const low: string[] = [];
  const latest = (table: (typeof verifiableTables)[number]) => `LEFT JOIN LATERAL (
    SELECT confidence_level, at FROM public.verification_audit
    WHERE table_name = '${table}' AND record_id = target.id ORDER BY at DESC, id DESC LIMIT 1
  ) audit ON true`;

  for (const table of verifiableTables) {
    const from = `FROM public.${table} target ${latest(table)}`;
    const [c] = await query<Counts>(`SELECT count(*) AS total,
      count(*) FILTER (WHERE verification_status = 'verified' AND verified_by IS NOT NULL AND verified_at IS NOT NULL) AS verified,
      count(*) FILTER (WHERE verification_status = 'verified' AND (verified_by IS NULL OR verified_at IS NULL)) AS "unreviewedLegacy",
      count(*) FILTER (WHERE verification_status = 'in_review') AS "inReview",
      count(*) FILTER (WHERE verification_status = 'unverified') AS unverified,
      count(*) FILTER (WHERE verification_status = 'rejected') AS rejected,
      count(*) FILTER (WHERE verification_status = 'deprecated') AS deprecated,
      count(*) FILTER (WHERE audit.confidence_level IS NULL) AS "noConfidence" ${from}`);
    const records = await query<LowConfidence>(`SELECT target.id AS record_id,
      audit.confidence_level, to_char(audit.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at
      ${from} WHERE audit.confidence_level < 50 ORDER BY audit.confidence_level, target.id`);
    lines.push(
      `| ${table} | ${c.total} | ${c.verified} | ${c.unreviewedLegacy} | ${c.inReview} | ${c.unverified} | ${c.rejected} | ${c.deprecated} | ${c.noConfidence} | ${records.length} |`,
    );
    for (const r of records)
      low.push(`| ${table} | ${r.record_id} | ${r.confidence_level} | ${r.at} |`);
  }
  for (const table of otherCatalogueTables) {
    const [r] = await query<{ n: string }>(`SELECT count(*) AS n FROM public.${table}`);
    lines.push(`| ${table} | ${r.n} | N/A | N/A | N/A | N/A | N/A | N/A | N/A | N/A |`);
  }
  lines.push(
    '',
    'Only the first seven tables have verification status. The rest are totals only. No audit entry (or a latest entry with NULL confidence) is not a low score.',
    '',
    '## Records whose latest confidence is below 50',
    '',
  );
  if (low.length)
    lines.push(
      '| Table | Record ID | Confidence | At (UTC) |',
      '| --- | --- | ---: | --- |',
      ...low,
    );
  else lines.push('None.');

  const samples =
    await query<Sample>(`SELECT vc.id, b.name AS brand, m.name AS model, py.model_year AS year,
      mk.code AS market, t.name AS trim, vc.verification_status AS status
    FROM public.vehicle_configurations vc
    JOIN public.trims t ON t.id = vc.trim_id
    JOIN public.production_years py ON py.id = t.production_year_id
    JOIN public.markets mk ON mk.id = py.market_id
    JOIN public.generations g ON g.id = py.generation_id
    JOIN public.vehicle_models m ON m.id = g.model_id
    JOIN public.brands b ON b.id = m.brand_id
    ORDER BY b.slug, m.slug, py.model_year, mk.code, t.name, vc.id LIMIT 10`);
  lines.push(
    '',
    '## Variant sample',
    '',
    `Selected ${samples.length} of up to 10 existing vehicle configurations. Missing sample rows were not fabricated. Scores below are computed predictions, not audit entries.`,
    '',
    '| Brand | Model | Year | Market | Trim | Recorded status | Matched specs | Confidence | Proposed status |',
    '| --- | --- | ---: | --- | --- | --- | ---: | ---: | --- |',
  );
  const engine = new VdvEngine(query);
  for (const { id, brand, model, year, market, trim, status } of samples) {
    const result = await engine.verifyConfiguration(id);
    lines.push(
      `| ${escapeCell(brand)} | ${escapeCell(model)} | ${year ?? 'N/A'} | ${escapeCell(market)} | ${escapeCell(trim)} | ${status} | ${result.matchedSpecs}/${result.totalSpecs} | ${result.confidence} | ${result.proposedStatus} |`,
    );
  }
  return lines.join('\n') + '\n';
}

if (isEntrypoint(import.meta.url)) {
  async function main() {
    const report = await withCatalogSnapshot(buildReport);
    await mkdir(resolve(projectRoot, 'docs/reports'), { recursive: true });
    await writeFile(
      resolve(projectRoot, 'docs/reports/data-verification-report.md'),
      await format(report, { parser: 'markdown' }),
      'utf8',
    );
    console.log('[vdv] Wrote docs/reports/data-verification-report.md');
  }
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'VDV report failed');
    process.exitCode = 1;
  });
}
