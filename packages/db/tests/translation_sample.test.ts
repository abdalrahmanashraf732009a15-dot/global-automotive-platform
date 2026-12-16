/**
 * WP22, the parts that need no database: the glossary, the translation memory, and the
 * committed 200-unit sample.
 *
 * The drift assertion is the important one. docs/evidence/translation/sample-200.json is
 * what the reviewer reads, and it is generated, not written by hand; if the dataset, the
 * glossary or the memory changes and the artifact is not regenerated, this test says so
 * instead of letting the evidence describe a pipeline that no longer exists.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Glossary, normaliseSource } from '../../../scripts/translation/glossary.js';
import { TranslationMemory, sha256Hex } from '../../../scripts/translation/translator.js';
import {
  buildArtifact,
  buildSampleRows,
  loadConfigurations,
  selectUnits,
  TRANSLATABLE_FIELDS,
  type SampleArtifact,
} from '../../../scripts/translation/sample.js';

const artifact = JSON.parse(
  readFileSync(
    new URL('../../../docs/evidence/translation/sample-200.json', import.meta.url),
    'utf8',
  ),
) as SampleArtifact;

test('the glossary holds 100+ automotive terms, each with an Arabic rendering', () => {
  const glossary = Glossary.load();
  assert.ok(glossary.termCount >= 100, `glossary holds ${glossary.termCount} terms`);
  assert.equal(glossary.targetLocale, 'ar');
  const seen = new Set<string>();
  for (const term of glossary.terms) {
    assert.ok(term.en.trim().length > 0, 'a term has no English form');
    assert.ok(term.ar.trim().length > 0, `"${term.en}" has no Arabic form`);
    assert.ok(/[\u0600-\u06FF]/.test(term.ar), `"${term.en}" -> "${term.ar}" is not Arabic`);
    assert.ok(term.category.trim().length > 0, `"${term.en}" has no category`);
    const key = term.en.toLowerCase();
    assert.ok(!seen.has(key), `the glossary repeats "${term.en}"`);
    seen.add(key);
  }
});

test('the translation memory translates every sentence it claims', () => {
  const memory = TranslationMemory.load();
  assert.ok(memory.size >= 100, `memory holds ${memory.size} sentences`);
  const raw = JSON.parse(
    readFileSync(
      new URL('../../../scripts/translation/memory/en-ar.json', import.meta.url),
      'utf8',
    ),
  ) as { entries: Record<string, string> };
  for (const [source, target] of Object.entries(raw.entries)) {
    assert.ok(target.trim().length > 0, `"${source}" has an empty translation`);
    // A source that is itself a name (9G-TRONIC) may stay in Latin: that is a kept name, not
    // a missing translation, and the cache's provider column says an agent, not a person, wrote it.
    if (!/^[A-Za-z0-9 .-]+$/.test(source)) {
      assert.ok(/[\u0600-\u06FF]/.test(target), `"${source}" -> "${target}" carries no Arabic`);
    }
    assert.ok(
      !target.includes('\u2066'),
      'bidi isolation belongs to the renderer, not the stored text',
    );
  }
});

test('composing from the glossary puts the number after the noun, and reports what it cannot translate', () => {
  const glossary = Glossary.load();
  const speed = glossary.compose('8-Speed Automatic Transmission');
  assert.match(speed.text, /8 سرعات/);
  assert.deepEqual(speed.untranslated, []);
  const unknown = glossary.compose('Turbocharged Wankel rotary');
  assert.ok(unknown.untranslated.includes('Wankel'), 'an unknown token is reported, not invented');
  assert.ok(unknown.untranslated.includes('rotary'));
});

test('the committed sample is 200 configuration units from the real catalogue', () => {
  assert.equal(artifact.rows.length, 200);
  assert.equal(artifact.units, 200);
  assert.equal(artifact.target_locale, 'ar');
  const keys = new Set(artifact.rows.map((row) => `${row.entityKey}|${row.field}`));
  assert.equal(keys.size, 200, 'two units share one cache key');
  for (const row of artifact.rows) {
    assert.equal(row.entityType, 'vehicle_configuration');
    assert.equal(row.sourceLocale, 'en');
    assert.equal(row.targetLocale, 'ar');
    assert.equal(row.verificationStatus, 'unverified', 'nothing in the sample is verified');
    // No row may claim a person wrote it. The two machine providers are the agent (memory/en-ar.json)
    // and the glossary composer; order 056 widened the catalogue, so a 200-unit slice now draws on
    // both. What the assertion guards is unchanged: nothing here was written or signed off by a human.
    assert.ok(
      row.provider === 'agent-generated' || row.provider === 'glossary',
      `"${row.sourceText}" claims a person wrote it (provider ${row.provider})`,
    );
    assert.equal(row.sourceHash, sha256Hex(row.sourceText), `hash mismatch for ${row.entityKey}`);
    assert.ok(row.translatedText.trim().length > 0);
    // A name that stays in Latin (9G-TRONIC) is a kept name, not a missing translation.
    if (!/^[A-Za-z0-9 .-]+$/.test(row.sourceText)) {
      assert.ok(/[\u0600-\u06FF]/.test(row.translatedText), `"${row.sourceText}" has no Arabic`);
    }
    assert.ok(row.sourceUrl.startsWith('http'), `"${row.sourceText}" has no source URL`);
    assert.match(row.sourceRetrievedAt, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('the sample spans the catalogue, one unit per model', () => {
  const configurations = loadConfigurations();
  const byKey = new Map(configurations.map((configuration) => [configuration.key, configuration]));
  const publishesProse = (configuration: (typeof configurations)[number]): boolean =>
    TRANSLATABLE_FIELDS.some((field) => {
      const value = configuration.fields[field]?.value;
      return typeof value === 'string' && normaliseSource(value).length > 1;
    });
  const proseModels = new Set(
    configurations
      .filter(publishesProse)
      .map((configuration) => `${configuration.make}|${configuration.model}`),
  );
  const covered = new Set(artifact.rows.map((row) => row.entityKey));
  const sampledModels = new Set<string>();
  for (const key of covered) {
    const configuration = byKey.get(key);
    assert.ok(
      configuration,
      `the sample names ${key}, which is not a configuration in the dataset`,
    );
    sampledModels.add(`${configuration.make}|${configuration.model}`);
  }
  // Order 056 took the catalogue from 82 configurations to 2,443 across 510 models. A 200-unit
  // sample cannot hold every configuration any more, so what it must do is reach as many different
  // models as it has units: 200 units from 200 different models, not 200 rows from the first
  // directory. That is the property this test guards, and the count below is what makes it true.
  assert.equal(
    sampledModels.size,
    Math.min(artifact.rows.length, proseModels.size),
    'the sample does not span the catalogue: some units come from a model that is already in it',
  );
  assert.equal(
    artifact.configurations_in_dataset,
    configurations.length,
    'the sample describes a catalogue size the dataset no longer has',
  );
});

test('regenerating the sample changes nothing', async () => {
  const glossary = Glossary.load();
  const memory = TranslationMemory.load();
  const configurations = loadConfigurations();
  const rows = await buildSampleRows(selectUnits(configurations, 200), glossary, memory);
  const rebuilt = buildArtifact(rows, configurations.length, glossary, memory);
  assert.deepEqual(
    rebuilt,
    artifact,
    'docs/evidence/translation/sample-200.json is stale: re-run pnpm translate --sample',
  );
});
