import { Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import { MediaService } from '../media/media.service';
import { ListVehiclesDto } from './list-vehicles.dto';
import { VehicleDetail, VehicleFacets, VehicleList, VehicleSummary } from './vehicle.types';

import type {
  Brands,
  DataSources,
  ProductionYears,
  Selectable,
  Trims,
  VehicleConfigurations,
  VehicleModels,
} from '@gap/db/src/db-types';

/**
 * Content level rule (C6), enforced here as well as in the database trigger:
 *   no approved licensed image            -> level 1 at most
 *   image but no approved licensed model  -> level 2 at most
 *   image and approved licensed model     -> the stored level (up to 5)
 * "Approved" is the SQL function license_is_approved(). A stale stored level cannot raise what the API shows.
 */
const EFFECTIVE_LEVEL_SQL = `
LEAST(vc.content_level,
  CASE
    WHEN NOT EXISTS (SELECT 1 FROM vehicle_images i
                     WHERE i.production_year_id = py.id AND (i.trim_id IS NULL OR i.trim_id = vc.trim_id)
                       AND i.status = 'published' AND license_is_approved(i.license_id)) THEN 1
    WHEN NOT EXISTS (SELECT 1 FROM vehicle_3d_models m
                     WHERE m.generation_id = py.generation_id AND (m.trim_id IS NULL OR m.trim_id = vc.trim_id)
                       AND m.status = 'published' AND license_is_approved(m.license_id)) THEN 2
    ELSE 5
  END)`;

const BASE_FROM = `
FROM vehicle_configurations vc
JOIN trims t ON t.id = vc.trim_id
JOIN production_years py ON py.id = t.production_year_id
JOIN generations g ON g.id = py.generation_id
JOIN vehicle_models vm ON vm.id = g.model_id
JOIN brands b ON b.id = vm.brand_id
JOIN markets mk ON mk.id = py.market_id`;

const SUMMARY_COLUMNS = `
vc.id, b.name AS make, b.slug AS make_slug, vm.name AS model, vm.slug AS model_slug,
py.model_year AS year, t.name AS trim, vm.body_style,
mk.code AS market_code, mk.name AS market_name,
(SELECT e.fuel_type FROM engine_configurations ec
   JOIN engines e ON e.id = ec.engine_id
  WHERE ec.id = vc.engine_configuration_id) AS fuel,
vc.content_level AS stored_level, ${EFFECTIVE_LEVEL_SQL} AS effective_level, vc.verification_status,
(SELECT count(*)::int FROM vehicle_specifications sp WHERE sp.vehicle_configuration_id = vc.id)
  AS spec_count`;

/**
 * Join projection over the catalogue tables; every column type comes from the
 * generated schema types (packages/db/src/generated/db-types.ts), nothing hand-typed.
 * effective_level is the SQL EFFECTIVE_LEVEL_SQL expression (same domain as content_level).
 */
type SummaryRow = Pick<Selectable<VehicleConfigurations>, 'id' | 'verification_status'> & {
  make: Brands['name'];
  make_slug: Brands['slug'];
  model: VehicleModels['name'];
  model_slug: VehicleModels['slug'];
  year: ProductionYears['model_year'];
  trim: Trims['name'];
  body_style: VehicleModels['body_style'];
  market_code: string;
  market_name: string;
  fuel: string | null;
  stored_level: Selectable<VehicleConfigurations>['content_level'];
  effective_level: Selectable<VehicleConfigurations>['content_level'];
  spec_count: number;
};

function toSummary(r: SummaryRow): VehicleSummary {
  return {
    id: r.id,
    make: r.make,
    makeSlug: r.make_slug,
    model: r.model,
    modelSlug: r.model_slug,
    year: r.year,
    trim: r.trim,
    bodyStyle: r.body_style,
    storedContentLevel: r.stored_level,
    contentLevel: r.effective_level,
    verificationStatus: r.verification_status,
    specCount: r.spec_count,
    market: r.market_code,
    marketName: r.market_name,
    fuel: r.fuel,
  };
}

@Injectable()
export class VehiclesService {
  constructor(
    private readonly db: Db,
    private readonly media: MediaService,
  ) {}

  async list(q: ListVehiclesDto): Promise<VehicleList> {
    const where: string[] = [];
    const params: unknown[] = [];

    // Each filter adds its own WHERE clause only when the visitor set it. A car whose
    // record carries no value for a field is therefore never hidden by the filter existing,
    // only by the visitor asking for a value it does not have.
    if (q.make) {
      params.push(q.make);
      where.push(`b.slug = $${params.length}`);
    }
    if (q.model) {
      params.push(q.model);
      where.push(`vm.slug = $${params.length}`);
    }
    if (q.market) {
      params.push(q.market.toUpperCase());
      where.push(`mk.code = $${params.length}`);
    }
    if (q.bodyStyle) {
      params.push(q.bodyStyle);
      where.push(`vm.body_style = $${params.length}`);
    }
    if (q.fuel) {
      params.push(q.fuel);
      where.push(`EXISTS (SELECT 1 FROM engine_configurations ec
          JOIN engines e ON e.id = ec.engine_id
         WHERE ec.id = vc.engine_configuration_id AND e.fuel_type = $${params.length})`);
    }
    if (q.transmission) {
      params.push(q.transmission);
      where.push(`EXISTS (SELECT 1 FROM transmissions tx
         WHERE tx.id = vc.transmission_id AND tx.type = $${params.length})`);
    }
    if (q.drivetrain) {
      params.push(q.drivetrain);
      where.push(`EXISTS (SELECT 1 FROM drivetrains dv
         WHERE dv.id = vc.drivetrain_id AND dv.name = $${params.length})`);
    }
    if (q.year) {
      params.push(q.year);
      where.push(`py.model_year = $${params.length}`);
    }
    if (q.yearFrom) {
      params.push(q.yearFrom);
      where.push(`py.model_year >= $${params.length}`);
    }
    if (q.yearTo) {
      params.push(q.yearTo);
      where.push(`py.model_year <= $${params.length}`);
    }
    if (q.minLevel) {
      params.push(q.minLevel);
      where.push(`${EFFECTIVE_LEVEL_SQL} >= $${params.length}`);
    }

    // Every word must match the brand or the model, so "toyota corolla" narrows rather than
    // widens. The words are bound as parameters; nothing from the query reaches the SQL text.
    const words = (q.q ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 5);
    for (const word of words) {
      params.push(`%${word}%`);
      where.push(`(b.name ILIKE $${params.length} OR b.slug ILIKE $${params.length}
        OR vm.name ILIKE $${params.length} OR vm.slug ILIKE $${params.length})`);
    }

    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = await this.db.query<{ n: number }>(
      `SELECT count(*)::int AS n ${BASE_FROM} ${clause}`,
      params,
    );

    // Relevance is only a re-ordering of the same rows, and only when there is a query:
    // without one every row is equally relevant, and alphabetical is the honest order.
    const relevance = q.sort === 'relevance' && words.length > 0;
    let order = 'ORDER BY b.name, vm.name, py.model_year DESC NULLS LAST, t.name';
    if (relevance) {
      params.push((q.q ?? '').trim().toLowerCase());
      const term = params.length;
      order = `ORDER BY
        CASE
          WHEN lower(b.name) = $${term} OR lower(vm.name) = $${term} THEN 0
          WHEN lower(b.name) LIKE $${term} || '%' OR lower(vm.name) LIKE $${term} || '%' THEN 1
          ELSE 2
        END,
        b.name, vm.name, py.model_year DESC NULLS LAST, t.name`;
    }

    const rows = await this.db.query<SummaryRow>(
      `SELECT ${SUMMARY_COLUMNS} ${BASE_FROM} ${clause} ${order}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, q.take, q.skip],
    );
    return {
      items: rows.map(toSummary),
      total: total[0].n,
      take: q.take,
      skip: q.skip,
      sort: relevance ? 'relevance' : 'alphabetical',
    };
  }

  /** The values the filters can offer, read from the catalogue itself: a filter the data
   *  cannot answer is not offered, and a value that no car has is not invented. */
  async facets(): Promise<VehicleFacets> {
    const [markets, brands, models, bodyStyles, fuels, transmissions, drivetrains, years] =
      await Promise.all([
        this.db.query<{ code: string; name: string }>(
          `SELECT DISTINCT mk.code AS code, mk.name AS name ${BASE_FROM} ORDER BY mk.name`,
        ),
        this.db.query<{ slug: string; name: string }>(
          `SELECT DISTINCT b.slug AS slug, b.name AS name ${BASE_FROM} ORDER BY b.name`,
        ),
        this.db.query<{ makeSlug: string; slug: string; name: string }>(
          `SELECT DISTINCT b.slug AS "makeSlug", vm.slug AS slug, vm.name AS name ${BASE_FROM}
           ORDER BY b.slug, vm.name`,
        ),
        this.db.query<{ value: string }>(
          `SELECT DISTINCT vm.body_style AS value ${BASE_FROM}
            WHERE vm.body_style IS NOT NULL ORDER BY 1`,
        ),
        this.db.query<{ value: string }>(
          `SELECT DISTINCT e.fuel_type AS value
             FROM vehicle_configurations vc
             JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
             JOIN engines e ON e.id = ec.engine_id
            WHERE e.fuel_type IS NOT NULL ORDER BY 1`,
        ),
        this.db.query<{ value: string }>(
          `SELECT DISTINCT tx.type AS value
             FROM vehicle_configurations vc
             JOIN transmissions tx ON tx.id = vc.transmission_id
            ORDER BY 1`,
        ),
        this.db.query<{ value: string }>(
          `SELECT DISTINCT dv.name AS value
             FROM vehicle_configurations vc
             JOIN drivetrains dv ON dv.id = vc.drivetrain_id
            ORDER BY 1`,
        ),
        this.db.query<{ from: number | null; to: number | null }>(
          `SELECT min(py.model_year)::int AS "from", max(py.model_year)::int AS "to"
             FROM production_years py
             JOIN trims t ON t.production_year_id = py.id
             JOIN vehicle_configurations vc ON vc.trim_id = t.id`,
        ),
      ]);
    return {
      markets,
      brands,
      models,
      bodyStyles: bodyStyles.map((r) => r.value),
      fuels: fuels.map((r) => r.value),
      transmissions: transmissions.map((r) => r.value),
      drivetrains: drivetrains.map((r) => r.value),
      years: years[0] ?? { from: null, to: null },
    };
  }

  async one(id: string): Promise<VehicleDetail> {
    const rows = await this.db.query<SummaryRow & Record<string, unknown>>(
      `SELECT ${SUMMARY_COLUMNS}, mk.code AS market, py.id AS production_year_id, t.id AS trim_id,
              vc.updated_at::text AS updated_at,
              e.name AS engine_name, e.layout, e.cylinders, e.displacement_cc, e.aspiration, e.fuel_type,
              ec.power_hp, ec.power_kw, ec.torque_nm, ec.max_rpm, ec.emissions_standard,
              tr.code AS trans_code, tr.type AS trans_type, tr.gears, tr.name AS trans_name,
              dt.code AS drive_code, dt.name AS drive_name,
              d.length_mm, d.width_mm, d.height_mm, d.wheelbase_mm, d.curb_weight_kg, d.cargo_volume_l, d.fuel_tank_l,
              ds.name AS source_name, ds.url AS source_url, ds.retrieved_at AS source_retrieved
       ${BASE_FROM}
       JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
       JOIN engines e ON e.id = ec.engine_id
       JOIN transmissions tr ON tr.id = vc.transmission_id
       JOIN drivetrains dt ON dt.id = vc.drivetrain_id
       LEFT JOIN dimensions d ON d.vehicle_configuration_id = vc.id
       LEFT JOIN data_sources ds ON ds.id = vc.source_id
       WHERE vc.id = $1`,
      [id],
    );
    const r = rows[0];
    if (!r)
      throw new NotFoundException({ code: 'VEHICLE_NOT_FOUND', message: 'Vehicle not found' });

    // retrieved_at keeps its ::text cast (ISO string in the API); url is nullable per the schema.
    const extraSources = await this.db.query<
      Pick<Selectable<DataSources>, 'name' | 'url'> & { retrieved_at: string | null }
    >(
      `SELECT ds.name, ds.url, ds.retrieved_at::text AS retrieved_at FROM data_sources ds
       WHERE ds.id IN (SELECT source_id FROM vehicle_configurations WHERE id = $1
                       UNION SELECT ec.source_id FROM vehicle_configurations vc JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id WHERE vc.id = $1
                       UNION SELECT source_id FROM dimensions WHERE vehicle_configuration_id = $1
                       UNION SELECT source_id FROM vehicle_specifications WHERE vehicle_configuration_id = $1)
       ORDER BY ds.name`,
      [id],
    );
    // The specifications this configuration actually holds, each with its own state, its
    // source and when it was last written. A specification row that carries no value is
    // reported as an absence, never as a zero.
    const specs = await this.db.query<{
      code: string;
      name: string;
      unit: string | null;
      category: string | null;
      value_number: string | null;
      value_text: string | null;
      verification_status: string;
      source_name: string | null;
      source_url: string | null;
      source_retrieved: string | null;
      updated_at: string;
    }>(
      `SELECT sd.code, sd.name, sd.unit, sd.category,
              vs.value_number::text AS value_number, vs.value_text,
              vs.verification_status::text AS verification_status,
              ds.name AS source_name, ds.url AS source_url,
              ds.retrieved_at::text AS source_retrieved,
              vs.updated_at::text AS updated_at
         FROM vehicle_specifications vs
         JOIN specification_definitions sd ON sd.id = vs.definition_id
         LEFT JOIN data_sources ds ON ds.id = vs.source_id
        WHERE vs.vehicle_configuration_id = $1
        ORDER BY sd.sort_order, sd.code`,
      [id],
    );

    // The model this car belongs to: its generations, the years each one is recorded for,
    // and the other configurations of the same model that a comparison could stand on.
    const modelId = await this.db.query<{ model_id: string }>(
      `SELECT g.model_id FROM vehicle_configurations vc
         JOIN trims t ON t.id = vc.trim_id
         JOIN production_years py ON py.id = t.production_year_id
         JOIN generations g ON g.id = py.generation_id
        WHERE vc.id = $1`,
      [id],
    );
    const generations = modelId[0]
      ? await this.db.query<{
          code: string | null;
          start_year: number | null;
          end_year: number | null;
          model_year: number | null;
          market: string;
        }>(
          `SELECT g.code, g.start_year, g.end_year, py.model_year, mk.code AS market
             FROM generations g
             JOIN production_years py ON py.generation_id = g.id
             JOIN markets mk ON mk.id = py.market_id
            WHERE g.model_id = $1
            ORDER BY py.model_year DESC NULLS LAST, mk.code`,
          [modelId[0].model_id],
        )
      : [];
    const siblings = modelId[0]
      ? await this.db.query<{
          id: string;
          trim: string | null;
          model_year: number | null;
          market: string;
          spec_count: number;
        }>(
          `SELECT vc.id, t.name AS trim, py.model_year, mk.code AS market,
                  (SELECT count(*)::int FROM vehicle_specifications sp
                    WHERE sp.vehicle_configuration_id = vc.id) AS spec_count
             FROM vehicle_configurations vc
             JOIN trims t ON t.id = vc.trim_id
             JOIN production_years py ON py.id = t.production_year_id
             JOIN generations g ON g.id = py.generation_id
             JOIN markets mk ON mk.id = py.market_id
            WHERE g.model_id = $1
            ORDER BY py.model_year DESC NULLS LAST, t.name`,
          [modelId[0].model_id],
        )
      : [];

    // Values for every sibling configuration, so the page can compare trims only where both
    // sides actually hold a value. A missing value stays missing in the comparison.
    const siblingIds = siblings.map((t) => t.id);
    const siblingSpecs = siblingIds.length
      ? await this.db.query<{
          configuration_id: string;
          code: string;
          name: string;
          unit: string | null;
          value_number: string | null;
          value_text: string | null;
        }>(
          `SELECT vs.vehicle_configuration_id AS configuration_id, sd.code, sd.name, sd.unit,
                  vs.value_number::text AS value_number, vs.value_text
             FROM vehicle_specifications vs
             JOIN specification_definitions sd ON sd.id = vs.definition_id
            WHERE vs.vehicle_configuration_id = ANY($1::uuid[])
            ORDER BY sd.sort_order, sd.code`,
          [siblingIds],
        )
      : [];

    const images = await this.media.imagesForTrim(
      r.production_year_id as string,
      r.trim_id as string,
    );
    const hasDimensions =
      r.length_mm !== null ||
      r.width_mm !== null ||
      r.height_mm !== null ||
      r.wheelbase_mm !== null ||
      r.curb_weight_kg !== null;
    return {
      ...toSummary(r),
      market: r.market as string,
      engine: {
        name: r.engine_name,
        layout: r.layout,
        cylinders: r.cylinders,
        displacementCc: r.displacement_cc,
        aspiration: r.aspiration,
        fuelType: r.fuel_type,
        powerHp: num(r.power_hp),
        powerKw: num(r.power_kw),
        torqueNm: num(r.torque_nm),
        maxRpm: r.max_rpm,
        emissionsStandard: r.emissions_standard,
      },
      transmission: { code: r.trans_code, type: r.trans_type, gears: r.gears, name: r.trans_name },
      drivetrain: { code: r.drive_code, name: r.drive_name },
      dimensions: hasDimensions
        ? {
            lengthMm: r.length_mm,
            widthMm: r.width_mm,
            heightMm: r.height_mm,
            wheelbaseMm: r.wheelbase_mm,
            curbWeightKg: r.curb_weight_kg,
            cargoVolumeL: r.cargo_volume_l,
            fuelTankL: num(r.fuel_tank_l),
          }
        : null,
      sources: extraSources.map((s) => ({ name: s.name, url: s.url, retrievedAt: s.retrieved_at })),
      media: images,
      specs: specs.map((sp) => ({
        code: sp.code,
        name: sp.name,
        unit: sp.unit,
        category: sp.category,
        // This branch has no value_state column (it arrives with the catalogue branch), so
        // the state is read from the row itself: a value, or a stated absence.
        state: sp.value_number !== null || sp.value_text !== null ? 'value' : 'unknown',
        valueNumber: num(sp.value_number),
        valueText: sp.value_text,
        verificationStatus: sp.verification_status,
        sourceName: sp.source_name,
        sourceUrl: sp.source_url,
        retrievedAt: sp.source_retrieved,
        updatedAt: sp.updated_at,
      })),
      generations: generations.map((g) => ({
        code: g.code,
        startYear: g.start_year,
        endYear: g.end_year,
        modelYear: g.model_year,
        market: g.market,
      })),
      trims: siblings.map((t) => ({
        id: t.id,
        trim: t.trim,
        modelYear: t.model_year,
        market: t.market,
        specCount: t.spec_count,
        current: t.id === id,
        specs: siblingSpecs
          .filter((sp) => sp.configuration_id === t.id)
          .map((sp) => ({
            code: sp.code,
            name: sp.name,
            unit: sp.unit,
            valueNumber: num(sp.value_number),
            valueText: sp.value_text,
          })),
      })),
      updatedAt:
        [r.updated_at as string | undefined, ...specs.map((sp) => sp.updated_at)]
          .filter((v): v is string => typeof v === 'string')
          .sort()
          .pop() ?? null,
    };
  }
}

function num(v: unknown): number | null {
  return v === null || v === undefined ? null : Number(v);
}
