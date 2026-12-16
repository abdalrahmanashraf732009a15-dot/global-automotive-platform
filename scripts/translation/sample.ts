/**
 * The 200-configuration sample, and the only place the pipeline writes to the database.
 *
 * What a "configuration" is here, said plainly because the order's number does not match
 * the catalogue: the committed dataset (data/vehicles/<make>/<model>.json) holds 82 real
 * vehicle configurations today, each publishing a set of English spec strings. Inventing
 * 118 more to reach 200 rows would be exactly the fake data order 012 forbids, so the
 * sample translates 200 configuration strings drawn from all 82 real configurations: a
 * unit is (configuration, field), round-robin across configurations so no model is left
 * out and every configuration contributes at least two. The README says the same thing,
 * and the pull request says it before a reviewer counts rows.
 *
 * Only fields a person reads are translated. Machine codes (`transmission_code` "6at",
 * `drivetrain_code` "4wd") and trim names ("DC-GL 2.7L- 4X4 AT") are identifiers, not
 * prose: they stay as published, which is also the owner's rule for brand and model names
 * inside Arabic UI.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Glossary, normaliseSource } from './glossary.js';
import { ensureDataSources } from '../../packages/db/src/translation-cache.js';
import {
  AgentProvider,
  GlossaryProvider,
  PgTranslationCache,
  TranslationMemory,
  sha256Hex,
  translateUnit,
  type TranslationUnit,
} from './translator.js';

export const ENTITY_TYPE = 'vehicle_configuration';
export const TARGET_LOCALE = 'ar';
export const DEFAULT_LIMIT = 200;

/** The fields a reader sees as prose. Order is the priority a configuration is sampled in. */
export const TRANSLATABLE_FIELDS = [
  'engine_description',
  'transmission',
  'drivetrain',
  'fuel_type',
  'body_style',
  'electrification',
  'power_basis',
  'torque_basis',
] as const;

export interface DatasetField {
  value: unknown;
  source_url: string;
  retrieved_at: string;
}

export interface Configuration {
  key: string;
  make: string;
  model: string;
  variant: string;
  market: string;
  fields: Record<string, DatasetField>;
}

export interface SampleRow {
  entityType: string;
  entityKey: string;
  field: string;
  sourceLocale: string;
  targetLocale: string;
  sourceText: string;
  sourceHash: string;
  translatedText: string;
  provider: string;
  glossaryVersion: string | null;
  glossaryHits: number;
  untranslatedTokens: string[];
  sourceUrl: string;
  sourceRetrievedAt: string;
  verificationStatus: string;
}

export interface SampleArtifact {
  about: string;
  generated_from: string;
  glossary_version: string;
  memory_version: string;
  target_locale: string;
  configurations_in_dataset: number;
  units: number;
  rows: SampleRow[];
}

const repoRoot = new URL('../../', import.meta.url);

export function loadConfigurations(root = repoRoot): Configuration[] {
  const dir = fileURLToPath(new URL('data/vehicles/', root));
  const configurations: Configuration[] = [];
  for (const make of readdirSync(dir, { withFileTypes: true })) {
    if (!make.isDirectory()) continue;
    const makeDir = `${dir}${make.name}/`;
    for (const file of readdirSync(makeDir)
      .filter((f) => f.endsWith('.json'))
      .sort()) {
      const model = JSON.parse(readFileSync(`${makeDir}${file}`, 'utf8')) as {
        make: string;
        model: string;
        market: string;
        variants: { name: string; fields: Record<string, DatasetField> }[];
      };
      /* The dataset publishes a few models with two spec blocks under one name (two
         MODEL-LEVEL rows on the same page), so the key carries the block's position in
         the file. Without it, two different configurations share one cache row and the
         sample silently loses eleven of them. */
      for (const [position, variant] of model.variants.entries()) {
        configurations.push({
          key: `${model.make}/${model.model}#${position + 1}:${variant.name}`,
          make: model.make,
          model: model.model,
          variant: variant.name,
          market: model.market,
          fields: variant.fields,
        });
      }
    }
  }
  // Deterministic order: the sample must not depend on the filesystem's mood.
  configurations.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return configurations;
}

/**
 * Round-robin across models, so the sample spans the catalogue instead of its first files.
 *
 * Order 056 raised the catalogue from 82 configurations to 2,443 across 510 models. Round-robin
 * across configurations then filled all 200 units from the first 200 rows in key order, which
 * described one corner of the data. Grouping by model first means each of the 200 units comes from
 * a different model where the catalogue has that many, so the sample still answers the question it
 * was built to answer: what does this catalogue look like, not what does its first directory look
 * like. Within a model, a configuration's fields keep their own order and each unit still names the
 * configuration it came from.
 */
export function selectUnits(
  configurations: Configuration[],
  limit = DEFAULT_LIMIT,
): TranslationUnit[] {
  // One queue per model. Inside a model its configurations alternate, so a model with six trims
  // does not fill the sample before its neighbour with one.
  const perModel = new Map<string, { configuration: Configuration; field: string }[][]>();
  for (const configuration of configurations) {
    const fields = TRANSLATABLE_FIELDS.filter((field) => {
      const value = configuration.fields[field]?.value;
      return typeof value === 'string' && normaliseSource(value).length > 1;
    });
    if (fields.length === 0) continue;
    const key = `${configuration.make}\u0000${configuration.model}`;
    const blocks = perModel.get(key) ?? [];
    blocks.push(fields.map((field) => ({ configuration, field })));
    perModel.set(key, blocks);
  }

  const queues = [...perModel.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, blocks]) => {
      const ordered: { configuration: Configuration; field: string }[] = [];
      for (let round = 0; ordered.length < blocks.length * 0 + 1_000; round += 1) {
        let placed = false;
        for (const block of blocks) {
          const item = block[round];
          if (!item) continue;
          placed = true;
          ordered.push(item);
        }
        if (!placed) break;
      }
      return ordered;
    });

  const units: TranslationUnit[] = [];
  for (let round = 0; units.length < limit; round += 1) {
    let placed = false;
    for (const queue of queues) {
      if (units.length >= limit) break;
      const item = queue[round];
      if (!item) continue;
      placed = true;
      const datasetField = item.configuration.fields[item.field];
      units.push({
        entityType: ENTITY_TYPE,
        entityKey: item.configuration.key,
        field: item.field,
        sourceLocale: 'en',
        targetLocale: TARGET_LOCALE,
        sourceText: normaliseSource(String(datasetField.value)),
        sourceId: '',
        sourceUrl: datasetField.source_url,
        sourceRetrievedAt: datasetField.retrieved_at,
      });
    }
    if (!placed) break;
  }
  return units;
}

export async function buildSampleRows(
  units: TranslationUnit[],
  glossary: Glossary,
  memory: TranslationMemory,
): Promise<SampleRow[]> {
  const agent = new AgentProvider(memory, glossary);
  const fallback = new GlossaryProvider(glossary);
  const rows: SampleRow[] = [];
  for (const unit of units) {
    const outcome = agent.translate(unit.sourceText) ?? fallback.translate(unit.sourceText);
    rows.push({
      entityType: unit.entityType,
      entityKey: unit.entityKey,
      field: unit.field,
      sourceLocale: unit.sourceLocale,
      targetLocale: unit.targetLocale,
      sourceText: unit.sourceText,
      sourceHash: sha256Hex(unit.sourceText),
      translatedText: outcome.text,
      provider: outcome.provider,
      glossaryVersion: outcome.glossaryVersion,
      glossaryHits: outcome.glossaryHits,
      untranslatedTokens: outcome.untranslated,
      sourceUrl: unit.sourceUrl ?? '',
      sourceRetrievedAt: unit.sourceRetrievedAt ?? '',
      verificationStatus: 'unverified',
    });
  }
  return rows;
}

export function buildArtifact(
  rows: SampleRow[],
  configurationsInDataset: number,
  glossary: Glossary,
  memory: TranslationMemory,
): SampleArtifact {
  return {
    about:
      'WP22 sample: 200 configuration strings from the committed catalogue, translated to Arabic and cached. ' +
      'Every row carries the source URL and retrieval date of the English it translates. Nothing here is verified, ' +
      'and the provider says why: agent-generated means an AI agent wrote the Arabic into memory/en-ar.json, and no ' +
      'person has read or signed it off.',
    generated_from: 'data/vehicles/*/*.json',
    glossary_version: glossary.version,
    memory_version: memory.version,
    target_locale: TARGET_LOCALE,
    configurations_in_dataset: configurationsInDataset,
    units: rows.length,
    rows,
  };
}

export interface SampleOptions {
  limit: number;
  out: string;
  write: boolean;
  databaseUrl?: string;
}

export async function runSample(
  argv: string[],
  files: { glossary: Glossary; memory: TranslationMemory },
): Promise<number> {
  const { glossary, memory } = files;
  const limitArg = argv[argv.indexOf('--sample') + 1];
  const limit = limitArg && /^\d+$/.test(limitArg) ? Number(limitArg) : DEFAULT_LIMIT;
  const outArg = argv.indexOf('--out');
  const out = outArg === -1 ? 'docs/evidence/translation/sample-200.json' : argv[outArg + 1];
  const write = argv.includes('--write');

  const configurations = loadConfigurations();
  const units = selectUnits(configurations, limit);
  const rows = await buildSampleRows(units, glossary, memory);
  const artifact = buildArtifact(rows, configurations.length, glossary, memory);

  const outPath = fileURLToPath(new URL(out, repoRoot));
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(artifact, null, 2)}\n`, 'utf8');

  const needsReview = rows.filter((row) => row.untranslatedTokens.length > 0).length;
  process.stdout.write(
    `${rows.length} units from ${configurations.length} configurations -> ${out}\n` +
      `  providers: ${summarise(rows)}\n` +
      `  units still carrying Latin tokens the glossary does not know: ${needsReview}\n`,
  );

  if (!write) return 0;

  const cache = new PgTranslationCache();
  await cache.connect();
  try {
    const sourceIds = await ensureDataSources(
      rows.map((row) => ({ sourceUrl: row.sourceUrl, sourceRetrievedAt: row.sourceRetrievedAt })),
    );
    /* One row at a time, on purpose. The cache's second lookup is "has this sentence been
       translated already", and that question can only be answered by a row that is already
       in the table: batching the run and upserting at the end meant every unit of one run
       saw an empty cache, and 200 units produced 104 sentences with zero `reused_from`.
       Writing as we go is what makes the reuse visible and keeps the forty renderings of
       "Petrol" down to one. */
    const agent = new AgentProvider(memory, glossary);
    const fallback = new GlossaryProvider(glossary);
    let written = 0;
    let reused = 0;
    for (const [index, unit] of units.entries()) {
      const row = rows[index];
      const cacheRow = await translateUnit(
        { ...unit, sourceId: sourceIds.get(row.sourceUrl) ?? '' },
        cache,
        { agent, glossaryProvider: fallback },
      );
      if (cacheRow.reusedFrom) reused += 1;
      written += await cache.upsert([cacheRow]);
    }
    process.stdout.write(`  reused from an earlier row: ${reused} of ${units.length}\n`);
    const stats = await cache.stats();
    process.stdout.write(
      `  written: ${written} changed row(s); cache now holds ${stats.rows} row(s) ` +
        `(${JSON.stringify(stats.byProvider)}), ${stats.needsReview} needing review\n`,
    );
  } finally {
    await cache.close();
  }
  return 0;
}

const summarise = (rows: SampleRow[]): string => {
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.provider] = (counts[row.provider] ?? 0) + 1;
  return Object.entries(counts)
    .map(([provider, n]) => `${provider}=${n}`)
    .join(' ');
};
