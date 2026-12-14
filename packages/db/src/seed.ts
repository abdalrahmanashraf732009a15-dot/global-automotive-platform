import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { databaseUrl } from './env.js';

/**
 * Seed: exactly 5 vehicles, every one with cited manufacturer sources. See seed/vehicles.json.
 *
 * Nothing here is verified. Every row is written at the default level, unverified, because a
 * source being cited is not a check being made: verification is a recorded act (verified_by,
 * verified_at, and a row in verification_audit), and this script cannot perform one. Rows that
 * claimed 'verified' here were the fake verified that migration 0010 demotes.
 */

/**
 * A source this seed cites, with the licence reading that goes with it.
 *
 * Every one of these is a manufacturer's own document: no licence grants reuse, so each carries
 * an `asset_licenses` row of type `proprietary-source` with the reading recorded as evidence, and
 * `data_sources.license_id` points at it. Order 010 §0.6 refuses a source that has neither a
 * licence nor a recorded proprietary source; a notes string alone is not a record.
 */
interface Src {
  name: string;
  url: string;
  licence: {
    licenseType: string;
    publisher: string;
    commercialUseAllowed: boolean;
    modificationAllowed: boolean;
    attributionRequired: boolean;
    redistributionAllowed: boolean;
    /** What was read, where, and when: the evidence behind the licence type. */
    evidence: string;
  };
}
interface Veh {
  key: string;
  manufacturer: { name: string; slug: string; country: string };
  brand: { name: string; slug: string };
  model: { name: string; slug: string; bodyStyle: string };
  generation: { code: string; name: string; startYear: number; codeNote: string };
  market: { code: string; name: string };
  modelYear: number;
  trim: { name: string; code: string | null };
  engine: {
    code: string;
    name: string;
    layout: string;
    cylinders: number;
    displacementCc: number;
    aspiration: string;
    fuel: string;
  };
  engineConfig: {
    powerHp?: number;
    powerPs?: number;
    torqueLbFt?: number;
    torqueNm?: number;
    maxRpm: number | null;
    electrification: string;
    emissions?: string;
  };
  transmission: { code: string; type: string; gears: number | null; name: string } | null;
  drivetrain: { code: string; name: string };
  specs: { code: string; number: number }[];
  dimensions: Record<string, number | null> | null;
  sourceKeys: string[];
  sourcedFields: string;
}

const LB_FT_TO_NM = 1.3558179483;
const HP_TO_KW = 0.745699872;
const PS_TO_KW = 0.73549875;
const IN_TO_MM = 25.4;
const LB_TO_KG = 0.45359237;
const CUFT_TO_L = 28.3168466;
const r1 = (n: number) => Math.round(n * 10) / 10;

const SPEC_DEFS = [
  { code: 'compression_ratio', name: 'Compression ratio', unit: ':1', category: 'engine' },
  { code: 'redline_rpm', name: 'Redline', unit: 'rpm', category: 'engine' },
];

export async function seed(url: string): Promise<{ vehicles: number }> {
  const data = JSON.parse(
    readFileSync(fileURLToPath(new URL('../seed/vehicles.json', import.meta.url)), 'utf8'),
  ) as {
    retrievedAt: string;
    sources: Record<string, Src>;
    vehicles: Veh[];
  };
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  const mediaBefore = (await c.query<{ n: number }>('SELECT count(*)::int AS n FROM media_assets'))
    .rows[0].n;
  try {
    await c.query('BEGIN');
    const existing = await c.query('SELECT count(*)::int AS n FROM vehicle_configurations');
    if (existing.rows[0].n > 0) {
      await c.query('ROLLBACK');
      console.log('seed skipped: vehicle_configurations is not empty');
      return { vehicles: existing.rows[0].n };
    }
    const one = async <T = { id: string }>(sql: string, params: unknown[]): Promise<T> =>
      (await c.query(sql, params)).rows[0] as T;

    const sourceIds = new Map<string, string>();
    for (const [key, s] of Object.entries(data.sources)) {
      const licence = await one(
        `INSERT INTO asset_licenses
           (license_type, source_url, source_name, commercial_use_allowed, modification_allowed,
            attribution_required, attribution_text, redistribution_allowed, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [
          s.licence.licenseType,
          s.url,
          s.name,
          s.licence.commercialUseAllowed,
          s.licence.modificationAllowed,
          s.licence.attributionRequired,
          // ck_license_attribution_text refuses attribution_required without the text to print.
          `${s.licence.publisher} — ${s.name}`,
          s.licence.redistributionAllowed,
          s.licence.evidence,
        ],
      );
      const row = await one(
        `INSERT INTO data_sources (name, url, retrieved_at, notes, license_id)
         VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [
          s.name,
          s.url,
          data.retrievedAt,
          `proprietary-source: ${s.licence.publisher}. Manufacturer document. Only factual numbers are copied; no text, images or logos are reused.`,
          licence.id,
        ],
      );
      sourceIds.set(key, row.id);
    }
    const defIds = new Map<string, string>();
    for (const [i, d] of SPEC_DEFS.entries()) {
      const row = await one(
        `INSERT INTO specification_definitions (scope, code, name, data_type, unit, category, sort_order) VALUES ('vehicle',$1,$2,'number',$3,$4,$5) RETURNING id`,
        [d.code, d.name, d.unit, d.category, i],
      );
      defIds.set(d.code, row.id);
    }
    // Every row this seed creates gets a provenance row, so no manufacturer, brand or model can
    // exist without a recorded source: validate-data.ts fails on one that has none.
    const provenance = async (entityType: string, entityId: string, sourceKey: string) => {
      const source = data.sources[sourceKey];
      await c.query(
        `INSERT INTO audit_logs (action, entity_type, entity_id, changes)
         VALUES ('seed.upsert', $1, $2, $3::jsonb)`,
        [
          entityType,
          entityId,
          JSON.stringify({
            source_id: sourceIds.get(sourceKey),
            source_url: source.url,
            origin: 'seed',
            source_key: sourceKey,
          }),
        ],
      );
    };
    const cache = new Map<string, string>();
    const once = async (
      key: string,
      make: () => Promise<string>,
      provenanceFor?: { entityType: string; sourceKey: string },
    ) => {
      if (!cache.has(key)) {
        const id = await make();
        cache.set(key, id);
        if (provenanceFor) {
          await provenance(provenanceFor.entityType, id, provenanceFor.sourceKey);
        }
      }
      return cache.get(key)!;
    };

    for (const v of data.vehicles) {
      const primarySource = sourceIds.get(v.sourceKeys[0])!;
      const manufacturerId = await once(
        `mfr:${v.manufacturer.slug}`,
        async () =>
          (
            await one(
              `INSERT INTO manufacturers (name, slug, country_code) VALUES ($1,$2,$3) RETURNING id`,
              [v.manufacturer.name, v.manufacturer.slug, v.manufacturer.country],
            )
          ).id,
        { entityType: 'manufacturers', sourceKey: v.sourceKeys[0] },
      );
      const brandId = await once(
        `brand:${v.brand.slug}`,
        async () =>
          (
            await one(
              `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1,$2,$3) RETURNING id`,
              [manufacturerId, v.brand.name, v.brand.slug],
            )
          ).id,
        { entityType: 'brands', sourceKey: v.sourceKeys[0] },
      );
      const modelId = (
        await one(
          `INSERT INTO vehicle_models (brand_id, name, slug, body_style, status) VALUES ($1,$2,$3,$4,'draft') RETURNING id`,
          [brandId, v.model.name, v.model.slug, v.model.bodyStyle],
        )
      ).id;
      await provenance('vehicle_models', modelId, v.sourceKeys[0]);
      const genId = (
        await one(
          `INSERT INTO generations (model_id, code, name, start_year) VALUES ($1,$2,$3,$4) RETURNING id`,
          [modelId, v.generation.code, v.generation.name, v.generation.startYear],
        )
      ).id;
      const marketId = await once(
        `market:${v.market.code}`,
        async () =>
          (
            await one(`INSERT INTO markets (code, name) VALUES ($1,$2) RETURNING id`, [
              v.market.code,
              v.market.name,
            ])
          ).id,
      );
      const pyId = (
        await one(
          `INSERT INTO production_years (generation_id, market_id, model_year, notes) VALUES ($1,$2,$3,$4) RETURNING id`,
          [genId, marketId, v.modelYear, `Generation code note: ${v.generation.codeNote}`],
        )
      ).id;
      const trimId = (
        await one(
          `INSERT INTO trims (production_year_id, name, code, status) VALUES ($1,$2,$3,'draft') RETURNING id`,
          [pyId, v.trim.name, v.trim.code],
        )
      ).id;
      const engineId = (
        await one(
          `INSERT INTO engines (manufacturer_id, engine_code, name, layout, cylinders, displacement_cc, aspiration, fuel_type) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
          [
            manufacturerId,
            v.engine.code,
            v.engine.name,
            v.engine.layout,
            v.engine.cylinders,
            v.engine.displacementCc,
            v.engine.aspiration,
            v.engine.fuel,
          ],
        )
      ).id;
      const ec = v.engineConfig;
      const powerKw =
        ec.powerPs !== undefined
          ? r1(ec.powerPs * PS_TO_KW)
          : ec.powerHp !== undefined
            ? r1(ec.powerHp * HP_TO_KW)
            : null;
      const powerHp = ec.powerHp ?? (ec.powerPs !== undefined ? r1(ec.powerPs * 0.98632) : null);
      const torqueNm =
        ec.torqueNm ?? (ec.torqueLbFt !== undefined ? r1(ec.torqueLbFt * LB_FT_TO_NM) : null);
      const conv: string[] = [];
      if (ec.powerPs !== undefined)
        conv.push(`power printed as ${ec.powerPs} PS, converted to kW and hp`);
      if (ec.powerHp !== undefined)
        conv.push(`power printed as ${ec.powerHp} hp (SAE net), converted to kW`);
      if (ec.torqueLbFt !== undefined)
        conv.push(`torque printed as ${ec.torqueLbFt} lb-ft, converted to Nm`);
      const ecId = (
        await one(
          `INSERT INTO engine_configurations (engine_id, name, power_hp, power_kw, torque_nm, max_rpm, emissions_standard, electrification, verification_status, source_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'unverified',$9) RETURNING id`,
          [
            engineId,
            `${v.model.name} ${v.modelYear} ${v.market.code}`,
            powerHp,
            powerKw,
            torqueNm,
            ec.maxRpm,
            ec.emissions ?? null,
            ec.electrification,
            primarySource,
          ],
        )
      ).id;
      void conv;
      const tr = v.transmission ?? {
        code: 'UNSPECIFIED',
        type: 'unspecified',
        gears: null,
        name: 'Not stated in the cited source',
      };
      const transId = await once(
        `trans:${tr.code}`,
        async () =>
          (
            await one(
              `INSERT INTO transmissions (code, type, gears, name) VALUES ($1,$2,$3,$4) RETURNING id`,
              [tr.code, tr.type, tr.gears, tr.name],
            )
          ).id,
      );
      const dtId = await once(
        `dt:${v.drivetrain.code}`,
        async () =>
          (
            await one(`INSERT INTO drivetrains (code, name) VALUES ($1,$2) RETURNING id`, [
              v.drivetrain.code,
              v.drivetrain.name,
            ])
          ).id,
      );
      const vcId = (
        await one(
          `INSERT INTO vehicle_configurations (trim_id, engine_configuration_id, transmission_id, drivetrain_id, is_default, content_level, verification_status, source_id)
         VALUES ($1,$2,$3,$4,true,1,'unverified',$5) RETURNING id`,
          [trimId, ecId, transId, dtId, primarySource],
        )
      ).id;

      if (v.dimensions) {
        const d = v.dimensions;
        const mm = (mmKey: string, inKey: string) =>
          d[mmKey] ??
          (d[inKey] !== undefined && d[inKey] !== null
            ? Math.round((d[inKey] as number) * IN_TO_MM)
            : null);
        await c.query(
          `INSERT INTO dimensions (vehicle_configuration_id, length_mm, width_mm, height_mm, wheelbase_mm, curb_weight_kg, cargo_volume_l, fuel_tank_l, verification_status, source_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'unverified',$9)`,
          [
            vcId,
            mm('lengthMm', 'lengthIn'),
            mm('widthMm', 'widthIn'),
            mm('heightMm', 'heightIn'),
            mm('wheelbaseMm', 'wheelbaseIn'),
            d.curbLb != null ? Math.round(d.curbLb * LB_TO_KG) : (d.curbKg ?? null),
            d.cargoCuFt != null ? Math.round(d.cargoCuFt * CUFT_TO_L) : null,
            d.fuelTankGal != null ? r1(d.fuelTankGal * 3.785411784) : null,
            primarySource,
          ],
        );
      }
      for (const s of v.specs) {
        await c.query(
          `INSERT INTO vehicle_specifications (vehicle_configuration_id, definition_id, value_number, verification_status, source_id) VALUES ($1,$2,$3,'unverified',$4)`,
          [vcId, defIds.get(s.code), s.number, primarySource],
        );
      }
      await c.query(
        `INSERT INTO audit_logs (action, entity_type, entity_id, changes) VALUES ('seed','vehicle_configuration',$1,$2)`,
        [
          vcId,
          JSON.stringify({
            key: v.key,
            sources: v.sourceKeys.map((k) => data.sources[k].url),
            sourcedFields: v.sourcedFields,
            conversions: conv,
          }),
        ],
      );
    }
    /* The seed ships no pictures (order 018): every catalogue picture is
       withheld until its licence record allows display, and a seed that wrote
       one would put a picture on a page without that record. Counted inside the
       transaction, so a picture from anywhere else is not blamed on the seed. */
    const pictures = await c.query<{ n: number }>('SELECT count(*)::int AS n FROM media_assets');
    if (pictures.rows[0].n !== mediaBefore) {
      throw new Error(
        `seed inserted ${pictures.rows[0].n - mediaBefore} media asset(s); the seed ships no pictures (order 018)`,
      );
    }
    await c.query('COMMIT');
    return { vehicles: data.vehicles.length };
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    await c.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await seed(databaseUrl);
  console.log(`seeded vehicles: ${r.vehicles}`);
}
