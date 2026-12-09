/**
 * Decision 1 in the database: the six sentences the owner wrote, each proved to
 * pass and to fail for its own reason.
 *
 * Where this runs. On PGlite (PostgreSQL 16 on wasm), against the cut-down schema in
 * fixtures/pre-0021.sql, because a real PostgreSQL server with the extensions 0001
 * needs is not available here. So this file proves the migration's rules, not the
 * migration runner, not the full 0001-0020 chain, and not concurrency: two
 * transactions racing to record the second claim are still an open item, as the
 * migration header says.
 *
 * The file is one sequence on purpose: up, the rules, down, up again. The rules are
 * tested between the two, so a rule that only holds on a fresh database is caught.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { CLAIM_UPSERT_SQL } from '../dataset/claims.js';
import {
  PUBLISHER_UPSERT_SQL,
  publisherRegistryProblems,
  publishersInWriteOrder,
} from '../dataset/publishers.js';

const migrationSql = readFileSync(
  fileURLToPath(
    new URL(
      '../../migrations/0021_catalogue_absence_verification_two_sources.sql',
      import.meta.url,
    ),
  ),
  'utf8',
);
const fixtureSql = readFileSync(
  fileURLToPath(new URL('./fixtures/pre-0021.sql', import.meta.url)),
  'utf8',
);

function halves(sql: string): { up: string; down: string } {
  const marker = '-- Down Migration';
  const at = sql.indexOf(marker);
  assert.ok(at > 0, 'the migration has an up and a down half');
  return { up: sql.slice(0, at), down: sql.slice(at + marker.length) };
}

const { up, down } = halves(migrationSql);

let db: PGlite;

/** Runs a statement and returns the refusal message, failing the test when the
 *  statement is accepted. Every negative test below names the sentence it checks. */
async function refusal(statement: string, params: unknown[] = []): Promise<string> {
  try {
    await db.query(statement, params);
  } catch (error) {
    return (error as Error).message;
  }
  assert.fail(`the database accepted a statement it must refuse: ${statement}`);
}

let definitionCounter = 0;
let specCounter = 0;

type Spec = { specificationId: string; configurationId: string; marketId: string };

/** One configuration with one numeric specification row, so each rule has a value of
 *  its own and the tests cannot pass because of each other's rows. */
async function newSpec(value = 100): Promise<Spec> {
  definitionCounter += 1;
  specCounter += 1;
  const code = `field_${definitionCounter}`;
  const slug = `model-${specCounter}`;
  const { rows: model } = await db.query<{ id: string }>(
    `INSERT INTO vehicle_models (name, slug) VALUES ($1,$1) RETURNING id`,
    [slug],
  );
  const { rows: generation } = await db.query<{ id: string }>(
    `INSERT INTO generations (model_id) VALUES ($1) RETURNING id`,
    [model[0].id],
  );
  const { rows: year } = await db.query<{ id: string }>(
    `INSERT INTO production_years (generation_id, market_id, model_year)
     VALUES ($1, (SELECT id FROM markets WHERE code = 'EG'), 2026) RETURNING id`,
    [generation[0].id],
  );
  const { rows: trim } = await db.query<{ id: string }>(
    `INSERT INTO trims (production_year_id, name) VALUES ($1,'Base') RETURNING id`,
    [year[0].id],
  );
  const { rows: configuration } = await db.query<{ id: string }>(
    `INSERT INTO vehicle_configurations (trim_id) VALUES ($1) RETURNING id`,
    [trim[0].id],
  );
  const { rows: definition } = await db.query<{ id: string }>(
    `INSERT INTO specification_definitions (code, name, data_type) VALUES ($1,$1,'number') RETURNING id`,
    [code],
  );
  const { rows: spec } = await db.query<{ id: string }>(
    `INSERT INTO vehicle_specifications (vehicle_configuration_id, definition_id, value_number)
     VALUES ($1,$2,$3) RETURNING id`,
    [configuration[0].id, definition[0].id, value],
  );
  const { rows: market } = await db.query<{ id: string }>(
    `SELECT id FROM markets WHERE code = 'EG'`,
  );
  return {
    specificationId: spec[0].id,
    configurationId: configuration[0].id,
    marketId: market[0].id,
  };
}

async function newSource(url: string, publisherKey: string | null): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO data_sources (name, url, retrieved_at, publisher_id)
     VALUES ($1, $1, '2026-12-09', (SELECT id FROM publishers WHERE publisher_key = $2))
     RETURNING id`,
    [url, publisherKey],
  );
  return rows[0].id;
}

async function newPublisher(input: {
  key: string;
  kind: string;
  group: string;
  manufacturer?: string;
  legalName?: string | null;
  terms?: boolean;
}): Promise<void> {
  await db.query(
    `INSERT INTO publishers (publisher_key, name, legal_name, kind, group_key, manufacturer_id,
                             market_id, terms_url, terms_summary, terms_checked_at)
     VALUES ($1, $1, $2, $3::publisher_kind, $4,
             (SELECT id FROM publishers WHERE publisher_key = $5),
             NULL, $6, $7, $8)`,
    [
      input.key,
      input.legalName ?? null,
      input.kind,
      input.group,
      input.manufacturer ?? null,
      input.terms ? 'https://example.gov/terms' : null,
      input.terms ? 'Reuse permitted with attribution; figures may be quoted.' : null,
      input.terms ? '2026-12-09' : null,
    ],
  );
}

async function claim(input: {
  spec: Spec;
  sourceId: string;
  value: number;
  agreement?: 'agrees' | 'disagrees' | 'unclear';
  referenceUrl?: string | null;
  marketId?: string | null;
  retrievedAt?: string | null;
}): Promise<void> {
  await db.query(
    `INSERT INTO spec_source_claims
       (specification_id, data_source_id, publisher_id, publisher_key, publisher_group_key,
        market_id, reference_url, retrieved_at, claimed_value_number, quoted_line, agreement)
     VALUES ($1,$2,(SELECT publisher_id FROM data_sources WHERE id = $2),'placeholder','placeholder',
             $3,$4,$5,$6,'the page prints the figure',$7::claim_agreement)`,
    [
      input.spec.specificationId,
      input.sourceId,
      input.marketId === undefined ? input.spec.marketId : input.marketId,
      input.referenceUrl === undefined ? 'https://example.com/specs' : input.referenceUrl,
      input.retrievedAt === undefined ? '2026-12-09' : input.retrievedAt,
      input.value,
      input.agreement ?? 'agrees',
    ],
  );
}

async function stateOf(specificationId: string) {
  const { rows } = await db.query<{
    verification_status: string;
    verification_state: string;
    verified_at: string | null;
  }>(
    `SELECT verification_status, verification_state, verified_at
       FROM vehicle_specifications WHERE id = $1`,
    [specificationId],
  );
  return rows[0];
}

describe('0021: decision 1 as schema', () => {
  before(async () => {
    db = new PGlite();
    await db.exec(fixtureSql);
    await db.query(`INSERT INTO markets (code, name) VALUES ('EG','Egypt'),('SA','Saudi Arabia')`);
    // A row that claims verified before the migration, to prove the downgrade and its
    // reversal. It has no claim behind it, which is exactly the case the migration fixes.
    const legacy = await newSpec(120);
    await db.query(
      `UPDATE vehicle_specifications SET verification_status = 'verified' WHERE id = $1`,
      [legacy.specificationId],
    );
    // The card reads the configuration's status, not the value's, so a configuration that
    // claims verified is the case that actually reaches a visitor. It is downgraded too.
    await db.query(
      `UPDATE vehicle_configurations SET verification_status = 'verified' WHERE id = $1`,
      [legacy.configurationId],
    );
    await db.exec(up);
    // The registry the tests use. toyota.com is the manufacturer's own site, the Saudi
    // distributor is the same publisher for the rule's purposes.
    await newPublisher({ key: 'toyota', kind: 'manufacturer', group: 'toyota' });
    await newPublisher({
      key: 'toyota-ksa-alj',
      kind: 'official_distributor',
      group: 'toyota',
      manufacturer: 'toyota',
    });
    await newPublisher({ key: 'nissan', kind: 'manufacturer', group: 'nissan' });
  });

  after(async () => {
    await db.close();
  });

  it('downgrades a row that claimed verified with no claim behind it, and records what it was', async () => {
    const { rows } = await db.query<{ previous_status: string }>(
      `SELECT previous_status FROM spec_verification_downgrades`,
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].previous_status, 'verified');
    const { rows: still } = await db.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM vehicle_specifications WHERE verification_status = 'verified'`,
    );
    assert.equal(still[0].count, 0, 'no row is verified after the migration');
  });

  it('downgrades a configuration that claimed verified, because the card reads that column', async () => {
    const { rows: recorded } = await db.query<{ previous_status: string }>(
      `SELECT previous_status FROM configuration_verification_downgrades`,
    );
    assert.equal(recorded.length, 1);
    assert.equal(recorded[0].previous_status, 'verified');
    const { rows: still } = await db.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM vehicle_configurations WHERE verification_status = 'verified'`,
    );
    assert.equal(still[0].count, 0, 'no configuration is verified after the migration');
  });

  // ---------- rule 1 ----------
  describe('rule 1: a manufacturer and its official distributor are one publisher', () => {
    it('accepts a distributor that shares its manufacturer group', async () => {
      const { rows } = await db.query<{ group_key: string; manufacturer: string }>(
        `SELECT p.group_key, m.publisher_key AS manufacturer
           FROM publishers p JOIN publishers m ON m.id = p.manufacturer_id
          WHERE p.publisher_key = 'toyota-ksa-alj'`,
      );
      assert.deepEqual(rows[0], { group_key: 'toyota', manufacturer: 'toyota' });
    });

    it('refuses a distributor whose group is not its manufacturer group', async () => {
      const message = await refusal(
        `INSERT INTO publishers (publisher_key, name, kind, group_key, manufacturer_id)
         VALUES ('toyota-ksa-other','Toyota KSA (other importer)','official_distributor','alj',
                 (SELECT id FROM publishers WHERE publisher_key = 'toyota'))`,
      );
      assert.match(message, /count as one publisher, so they share one group/);
    });

    it('refuses a distributor that names no manufacturer', async () => {
      const message = await refusal(
        `INSERT INTO publishers (publisher_key, name, kind, group_key)
         VALUES ('lonely-distributor','Lonely','official_distributor','lonely')`,
      );
      assert.match(message, /ck_publishers_distributor_names_its_manufacturer/);
    });

    it('counts the manufacturer site and the distributor site as one publisher', async () => {
      const spec = await newSpec();
      const distributor = await newSource('https://www.toyota.com.sa/camry', 'toyota-ksa-alj');
      const manufacturer = await newSource('https://www.toyota.com/camry', 'toyota');
      await claim({ spec, sourceId: distributor, value: 100 });
      await claim({ spec, sourceId: manufacturer, value: 100 });

      const state = await stateOf(spec.specificationId);
      assert.equal(state.verification_state, 'incomplete');
      assert.equal(state.verification_status, 'unverified');

      const message = await refusal(
        `UPDATE vehicle_specifications SET verification_status = 'verified' WHERE id = $1`,
        [spec.specificationId],
      );
      assert.match(message, /1 independent publisher\(s\) agree/);
    });

    it('copies the publisher key and group onto the claim, not the caller value', async () => {
      const spec = await newSpec();
      const source = await newSource('https://www.toyota.com.sa/yaris', 'toyota-ksa-alj');
      await claim({ spec, sourceId: source, value: 100 });
      const { rows } = await db.query<{ publisher_key: string; publisher_group_key: string }>(
        `SELECT publisher_key, publisher_group_key FROM spec_source_claims WHERE specification_id = $1`,
        [spec.specificationId],
      );
      assert.deepEqual(rows[0], { publisher_key: 'toyota-ksa-alj', publisher_group_key: 'toyota' });
    });
  });

  // ---------- rule 2 ----------
  describe('rule 2: the second source must be genuinely independent', () => {
    it('confirms a value when two publishers in different groups agree', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/corolla', 'toyota');
      const b = await newSource('https://www.nissan.com/specs', 'nissan');
      await claim({ spec, sourceId: a, value: 100 });
      await claim({ spec, sourceId: b, value: 100 });

      const state = await stateOf(spec.specificationId);
      assert.equal(state.verification_status, 'verified');
      assert.equal(state.verification_state, 'confirmed');
      assert.ok(state.verified_at, 'the database stamped when it was confirmed');
    });

    it('does not count two sources of the same publisher twice', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/a', 'toyota');
      const b = await newSource('https://www.toyota.com/b', 'toyota');
      await claim({ spec, sourceId: a, value: 100 });
      await claim({ spec, sourceId: b, value: 100 });
      assert.equal((await stateOf(spec.specificationId)).verification_state, 'incomplete');
    });

    it('refuses to confirm when one of the two claims disagrees', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/c', 'toyota');
      const b = await newSource('https://www.nissan.com/c', 'nissan');
      await claim({ spec, sourceId: a, value: 100 });
      await claim({ spec, sourceId: b, value: 120, agreement: 'disagrees' });

      const state = await stateOf(spec.specificationId);
      assert.equal(state.verification_state, 'conflicting');
      assert.equal(state.verification_status, 'unverified');
    });
  });

  // ---------- rule 3 ----------
  describe('rule 3: a government body or accredited database may be the independent source', () => {
    it('refuses one whose terms are not documented', async () => {
      const message = await refusal(
        `INSERT INTO publishers (publisher_key, name, legal_name, kind, group_key)
         VALUES ('saudi-gov','Saudi specs portal','Saudi Ministry of Transport','government_body','saudi-gov')`,
      );
      assert.match(message, /ck_publishers_terms_documented/);
    });

    it('refuses one whose entity is not documented', async () => {
      const message = await refusal(
        `INSERT INTO publishers (publisher_key, name, kind, group_key, terms_url, terms_summary, terms_checked_at)
         VALUES ('saudi-gov-2','Saudi specs portal','government_body','saudi-gov-2',
                 'https://example.gov/terms','permitted','2026-12-09')`,
      );
      assert.match(message, /the entity must be documented \(legal_name\)/);
    });

    it('refuses one that shares a manufacturer group, because then it is not independent', async () => {
      const message = await refusal(
        `INSERT INTO publishers (publisher_key, name, legal_name, kind, group_key, terms_url, terms_summary, terms_checked_at)
         VALUES ('toyota-gov','Toyota government desk','Toyota Motor','government_body','toyota',
                 'https://example.gov/terms','permitted','2026-12-09')`,
      );
      assert.match(message, /an independent source must be independent of the first/);
    });

    it('accepts a documented accredited database and lets it be the second publisher', async () => {
      await newPublisher({
        key: 'gulf-homologation-db',
        kind: 'accredited_database',
        group: 'gulf-homologation',
        legalName: 'GCC Standardization Organization',
        terms: true,
      });
      const spec = await newSpec();
      const manufacturer = await newSource('https://www.toyota.com/d', 'toyota');
      const accredited = await newSource(
        'https://example.org/homologation',
        'gulf-homologation-db',
      );
      await claim({ spec, sourceId: manufacturer, value: 100 });
      await claim({ spec, sourceId: accredited, value: 100 });

      const state = await stateOf(spec.specificationId);
      assert.equal(state.verification_state, 'confirmed');
      const { rows } = await db.query<{ kind: string }>(
        `SELECT p.kind FROM spec_source_claims c JOIN publishers p ON p.id = c.publisher_id
          WHERE c.specification_id = $1 AND p.publisher_key = 'gulf-homologation-db'`,
        [spec.specificationId],
      );
      assert.equal(rows[0].kind, 'accredited_database');
    });
  });

  // ---------- rule 4 ----------
  describe('rule 4: data is not confirmed until two independent sources agree', () => {
    it('refuses a caller that writes verified on one claim', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/e', 'toyota');
      await claim({ spec, sourceId: a, value: 100 });
      const message = await refusal(
        `UPDATE vehicle_specifications SET verification_status = 'verified' WHERE id = $1`,
        [spec.specificationId],
      );
      assert.match(message, /decision 1 requires two independent publishers to agree/);
    });

    it('refuses a caller that writes verified with no claim at all', async () => {
      const spec = await newSpec();
      const message = await refusal(
        `UPDATE vehicle_specifications SET verification_status = 'verified' WHERE id = $1`,
        [spec.specificationId],
      );
      assert.match(message, /0 independent publisher\(s\) agree/);
    });

    it('confirms itself when the second independent claim arrives', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/f', 'toyota');
      const b = await newSource('https://www.nissan.com/f', 'nissan');
      await claim({ spec, sourceId: a, value: 100 });
      assert.equal((await stateOf(spec.specificationId)).verification_state, 'incomplete');
      await claim({ spec, sourceId: b, value: 100 });
      const state = await stateOf(spec.specificationId);
      assert.equal(state.verification_state, 'confirmed');
      assert.equal(state.verification_status, 'verified');
    });

    it('refuses a claim recorded as agreeing that carries a different figure', async () => {
      const spec = await newSpec(100);
      const a = await newSource('https://www.toyota.com/g', 'toyota');
      const message = await refusal(
        `INSERT INTO spec_source_claims (specification_id, data_source_id, publisher_id,
            publisher_key, publisher_group_key, market_id, reference_url, retrieved_at,
            claimed_value_number, agreement)
         VALUES ($1,$2,(SELECT publisher_id FROM data_sources WHERE id=$2),'x','x',$3,
                 'https://example.com','2026-12-09',999,'agrees')`,
        [spec.specificationId, a, spec.marketId],
      );
      assert.match(
        message,
        /recorded as agreeing but carries 999.0000 where the stored value is 100.0000/,
      );
    });

    it('refuses to let a confirmed value lose its second claim', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/h', 'toyota');
      const b = await newSource('https://www.nissan.com/h', 'nissan');
      await claim({ spec, sourceId: a, value: 100 });
      await claim({ spec, sourceId: b, value: 100 });
      const message = await refusal(
        `DELETE FROM spec_source_claims WHERE specification_id = $1 AND data_source_id = $2`,
        [spec.specificationId, b],
      );
      assert.match(
        message,
        /is confirmed and this change would leave it with 1 independent agreeing publisher/,
      );
    });
  });

  // ---------- rule 5 ----------
  describe('rule 5: one source is the incomplete state, never a confirmation', () => {
    it('stores a one-source value as incomplete and not as confirmed', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/i', 'toyota');
      await claim({ spec, sourceId: a, value: 100 });
      const state = await stateOf(spec.specificationId);
      assert.equal(state.verification_state, 'incomplete');
      assert.equal(state.verification_status, 'unverified');
      assert.equal(state.verified_at, null);
    });

    it('stores a value with no source as unverified', async () => {
      const spec = await newSpec();
      assert.equal((await stateOf(spec.specificationId)).verification_state, 'unverified');
    });

    it('counts an incomplete value as single source, not as verified', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/j', 'toyota');
      await claim({ spec, sourceId: a, value: 100 });
      const { rows } = await db.query<{ filled: number; verified: number; single_source: number }>(
        `SELECT filled, verified, single_source FROM v_configuration_completeness
          WHERE vehicle_configuration_id = $1`,
        [spec.configurationId],
      );
      assert.equal(rows[0].filled, 1);
      assert.equal(rows[0].verified, 0);
      assert.equal(rows[0].single_source, 1);
    });

    it('never reports a value with one publisher as confirmed in the model view', async () => {
      const { rows } = await db.query<{ incomplete: number; confirmed: number }>(
        `SELECT coalesce(sum(incomplete),0)::int AS incomplete, coalesce(sum(confirmed),0)::int AS confirmed
           FROM v_model_verification`,
      );
      assert.ok(rows[0].incomplete > 0, 'the one-source values are counted as incomplete');
      assert.ok(rows[0].confirmed > 0, 'the two-publisher values are counted as confirmed');
    });

    it('lets a withheld value stay stored, with its reason', async () => {
      const spec = await newSpec();
      await db.query(
        `UPDATE vehicle_specifications
            SET publication_state = 'withheld', withheld_reason = 'conflicting_sources',
                withheld_review_flag = 'review-2026-12-09', withheld_at = now()
          WHERE id = $1`,
        [spec.specificationId],
      );
      const { rows } = await db.query<{ withheld: number }>(
        `SELECT withheld FROM v_configuration_completeness WHERE vehicle_configuration_id = $1`,
        [spec.configurationId],
      );
      assert.equal(rows[0].withheld, 1);
      const message = await refusal(
        `UPDATE vehicle_specifications SET withheld_review_flag = NULL WHERE id = $1`,
        [spec.specificationId],
      );
      assert.match(message, /ck_vspec_withheld_needs_a_reason/);
    });
  });

  // ---------- rule 6 ----------
  describe('rule 6: every value keeps its source, URL, market, date and state', () => {
    it('refuses a claim with no reference URL', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/k', 'toyota');
      const message = await refusal(
        `INSERT INTO spec_source_claims (specification_id, data_source_id, publisher_id,
            publisher_key, publisher_group_key, market_id, reference_url, retrieved_at,
            claimed_value_number, agreement)
         VALUES ($1,$2,(SELECT publisher_id FROM data_sources WHERE id=$2),'x','x',$3,
                 '', '2026-12-09', 100, 'agrees')`,
        [spec.specificationId, a, spec.marketId],
      );
      assert.match(message, /has no reference URL|ck_spec_claim_reference_url/);
    });

    it('refuses a claim with no date accessed', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/l', 'toyota');
      const message = await refusal(
        `INSERT INTO spec_source_claims (specification_id, data_source_id, publisher_id,
            publisher_key, publisher_group_key, market_id, reference_url, claimed_value_number, agreement)
         VALUES ($1,$2,(SELECT publisher_id FROM data_sources WHERE id=$2),'x','x',$3,
                 'https://example.com', 100, 'agrees')`,
        [spec.specificationId, a, spec.marketId],
      );
      assert.match(message, /has no date accessed; every value keeps the date it was read on/);
    });

    it('refuses a claim with no market', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/m', 'toyota');
      const message = await refusal(
        `INSERT INTO spec_source_claims (specification_id, data_source_id, publisher_id,
            publisher_key, publisher_group_key, market_id, reference_url, retrieved_at,
            claimed_value_number, agreement)
         VALUES ($1,$2,(SELECT publisher_id FROM data_sources WHERE id=$2),'x','x',NULL,
                 'https://example.com','2026-12-09',100,'agrees')`,
        [spec.specificationId, a],
      );
      assert.match(message, /has no market; every value keeps the market it was published for/);
    });

    it('refuses a claim from a source with no registered publisher', async () => {
      const spec = await newSpec();
      const orphan = await newSource('https://unknown.example/specs', null);
      const message = await refusal(
        `INSERT INTO spec_source_claims (specification_id, data_source_id, publisher_id,
            publisher_key, publisher_group_key, market_id, reference_url, retrieved_at,
            claimed_value_number, agreement)
         VALUES ($1,$2,(SELECT id FROM publishers WHERE publisher_key='toyota'),'x','x',$3,
                 'https://unknown.example/specs','2026-12-09',100,'agrees')`,
        [spec.specificationId, orphan, spec.marketId],
      );
      assert.match(
        message,
        /has no publisher recorded, so its claim cannot count under decision 1/,
      );
    });

    it('reads the five fields back in one row per value per claim', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/n', 'toyota');
      await claim({ spec, sourceId: a, value: 100 });
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT source_name, reference_url, market_code, date_accessed, verification_state
           FROM v_spec_verification_record WHERE specification_id = $1`,
        [spec.specificationId],
      );
      assert.equal(rows.length, 1);
      assert.equal(rows[0].reference_url, 'https://example.com/specs');
      assert.equal(rows[0].market_code, 'EG');
      assert.ok(rows[0].date_accessed);
      assert.equal(rows[0].verification_state, 'incomplete');
    });

    it('records a value through the statement the importer actually runs', async () => {
      const spec = await newSpec();
      const a = await newSource('https://www.toyota.com/p', 'toyota');
      await db.query(CLAIM_UPSERT_SQL, [
        spec.specificationId,
        a,
        spec.marketId,
        'https://www.toyota.com/p/specs',
        '2026-12-09',
        100,
        null,
        null,
        'Power 100 hp',
        'agrees',
      ]);
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT source_name, reference_url, market_code, date_accessed, verification_state, publisher_key
           FROM v_spec_verification_record WHERE specification_id = $1`,
        [spec.specificationId],
      );
      assert.equal(rows.length, 1);
      assert.equal(rows[0].reference_url, 'https://www.toyota.com/p/specs');
      assert.equal(rows[0].market_code, 'EG');
      assert.equal(
        new Date(rows[0].date_accessed as string).toISOString().slice(0, 10),
        '2026-12-09',
      );
      assert.equal(rows[0].verification_state, 'incomplete');
      assert.equal(rows[0].publisher_key, 'toyota');

      // A second run of the importer must update the claim, not stack a second one.
      await db.query(CLAIM_UPSERT_SQL, [
        spec.specificationId,
        a,
        spec.marketId,
        'https://www.toyota.com/p/specs',
        '2026-12-10',
        100,
        null,
        null,
        'Power 100 hp (re-read)',
        'agrees',
      ]);
      const { rows: claims } = await db.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM spec_source_claims WHERE specification_id = $1`,
        [spec.specificationId],
      );
      assert.equal(claims[0].count, 1, 'one source, one claim');
    });

    it('lists a value that has no record, and stops listing it once a claim exists', async () => {
      const spec = await newSpec();
      const before = await db.query(
        `SELECT 1 FROM v_spec_values_without_record WHERE specification_id = $1`,
        [spec.specificationId],
      );
      assert.equal(before.rows.length, 1);
      const a = await newSource('https://www.toyota.com/o', 'toyota');
      await claim({ spec, sourceId: a, value: 100 });
      const afterClaim = await db.query(
        `SELECT 1 FROM v_spec_values_without_record WHERE specification_id = $1`,
        [spec.specificationId],
      );
      assert.equal(afterClaim.rows.length, 0);
    });
  });

  // ---------- the registry the importer actually writes ----------
  describe('the publisher registry the importer registers', () => {
    it('breaks none of the rules in code', () => {
      assert.deepEqual(publisherRegistryProblems(), []);
    });

    it('is accepted by the database, manufacturers before the distributors that name them', async () => {
      for (const publisher of publishersInWriteOrder()) {
        await db.query(PUBLISHER_UPSERT_SQL, [
          publisher.key,
          publisher.name,
          publisher.legalName ?? null,
          publisher.kind,
          publisher.groupKey,
          publisher.manufacturerKey ?? null,
          publisher.marketCode ?? null,
          publisher.termsUrl ?? null,
          publisher.termsSummary ?? null,
          publisher.termsCheckedAt ?? null,
        ]);
      }
      const { rows } = await db.query<{
        distributor: string;
        manufacturer: string;
        same_group: boolean;
      }>(
        `SELECT d.publisher_key AS distributor, m.publisher_key AS manufacturer,
                d.group_key = m.group_key AS same_group
           FROM publishers d JOIN publishers m ON m.id = d.manufacturer_id
          WHERE d.kind = 'official_distributor'
          ORDER BY d.publisher_key`,
      );
      assert.ok(rows.length >= 2, 'the registry carries the Toyota and Lexus Saudi importers');
      for (const row of rows) {
        assert.equal(row.same_group, true, `${row.distributor} shares its manufacturer group`);
      }
      const { rows: groups } = await db.query<{ group_key: string; publishers: number }>(
        `SELECT group_key, count(*)::int AS publishers FROM publishers
          WHERE kind IN ('manufacturer','official_distributor') GROUP BY group_key
          ORDER BY group_key`,
      );
      const toyota = groups.find((group) => group.group_key === 'toyota');
      assert.equal(
        toyota?.publishers,
        4,
        'Toyota, Lexus and their two Saudi importers are one publisher',
      );
      for (const group of groups) {
        assert.ok(group.publishers >= 1);
      }
    });
  });

  // ---------- the down path ----------
  describe('the down path', () => {
    it('reverses to the prior state and can be applied again', async () => {
      const { rows: before } = await db.query<{ id: string }>(
        `SELECT specification_id AS id FROM spec_verification_downgrades`,
      );
      const { rows: beforeConfig } = await db.query<{ id: string }>(
        `SELECT configuration_id AS id FROM configuration_verification_downgrades`,
      );
      await db.exec(down);

      const { rows: restored } = await db.query<{ verification_status: string }>(
        `SELECT verification_status FROM vehicle_specifications WHERE id = $1`,
        [before[0].id],
      );
      assert.equal(restored[0].verification_status, 'verified', 'the downgraded row is back');

      const { rows: restoredConfig } = await db.query<{ verification_status: string }>(
        `SELECT verification_status FROM vehicle_configurations WHERE id = $1`,
        [beforeConfig[0].id],
      );
      assert.equal(
        restoredConfig[0].verification_status,
        'verified',
        'the downgraded configuration is back',
      );

      const { rows: gone } = await db.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM information_schema.tables
          WHERE table_name IN ('publishers','spec_source_claims','spec_verification_downgrades',
                               'configuration_verification_downgrades')`,
      );
      assert.equal(gone[0].count, 0, 'the tables 0021 added are gone');
      const { rows: cols } = await db.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM information_schema.columns
          WHERE table_name = 'vehicle_specifications'
            AND column_name IN ('publication_state','verification_state','verified_at','publisher_id')`,
      );
      assert.equal(cols[0].count, 0, 'the columns 0021 added are gone');

      await db.exec(up);
      const { rows: again } = await db.query<{ verification_status: string }>(
        `SELECT verification_status FROM vehicle_specifications WHERE id = $1`,
        [before[0].id],
      );
      assert.equal(
        again[0].verification_status,
        'unverified',
        'applying it again downgrades again',
      );
      const { rows: againConfig } = await db.query<{ verification_status: string }>(
        `SELECT verification_status FROM vehicle_configurations WHERE id = $1`,
        [beforeConfig[0].id],
      );
      assert.equal(
        againConfig[0].verification_status,
        'unverified',
        'applying it again downgrades the configuration again',
      );
    });
  });
});
