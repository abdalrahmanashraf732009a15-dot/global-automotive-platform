import { Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import { MediaService } from '../media/media.service';
import { ListVehiclesDto } from './list-vehicles.dto';
import { VehicleDetail, VehicleList, VehicleSummary } from './vehicle.types';

import type {
  Brands,
  DataSources,
  Drivetrains,
  EngineConfigurations,
  Engines,
  Markets,
  ProductionYears,
  Selectable,
  Transmissions,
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
py.model_year AS year, t.name AS trim, vm.body_style, mk.code AS market,
vc.content_level AS stored_level, ${EFFECTIVE_LEVEL_SQL} AS effective_level, vc.verification_status,
e.displacement_cc, e.fuel_type, e.cylinders,
ec.power_hp, ec.power_kw, ec.torque_nm,
tr.type AS trans_type, tr.gears, dt.name AS drive_name,
vc.price_amount, vc.price_currency, vc.price_type, vc.acceleration_0_100_s`;

/* The joins the summary columns read. They hang off vehicle_configurations, whose
   three references are NOT NULL, so they narrow nothing: a configuration always
   has its engine, transmission and drivetrain row. */
const SUMMARY_JOINS = `
JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
JOIN engines e ON e.id = ec.engine_id
JOIN transmissions tr ON tr.id = vc.transmission_id
JOIN drivetrains dt ON dt.id = vc.drivetrain_id`;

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
  market: Markets['code'];
  stored_level: Selectable<VehicleConfigurations>['content_level'];
  effective_level: Selectable<VehicleConfigurations>['content_level'];
  /* The figures the catalogue card prints. Each is nullable in the schema, and a
     null is passed through as null: the card draws what the record carries and
     nothing else. */
  displacement_cc: Engines['displacement_cc'];
  fuel_type: Engines['fuel_type'];
  cylinders: Engines['cylinders'];
  power_hp: Selectable<EngineConfigurations>['power_hp'];
  power_kw: Selectable<EngineConfigurations>['power_kw'];
  torque_nm: Selectable<EngineConfigurations>['torque_nm'];
  trans_type: Transmissions['type'];
  gears: Transmissions['gears'];
  drive_name: Drivetrains['name'];
  /* The price is an amount with a currency and a meaning, or nothing at all; the
     database refuses a half price (migration 0006). Null here means the record
     states none. */
  price_amount: Selectable<VehicleConfigurations>['price_amount'];
  price_currency: Selectable<VehicleConfigurations>['price_currency'];
  price_type: Selectable<VehicleConfigurations>['price_type'];
  acceleration_0_100_s: Selectable<VehicleConfigurations>['acceleration_0_100_s'];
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
    market: r.market,
    storedContentLevel: r.stored_level,
    contentLevel: r.effective_level,
    verificationStatus: r.verification_status,
    displacementCc: r.displacement_cc,
    fuelType: r.fuel_type,
    cylinders: r.cylinders,
    powerHp: num(r.power_hp),
    powerKw: num(r.power_kw),
    torqueNm: num(r.torque_nm),
    transmissionType: r.trans_type,
    transmissionGears: r.gears,
    drivetrainName: r.drive_name,
    priceAmount: num(r.price_amount),
    priceCurrency: r.price_currency,
    priceType: r.price_type,
    acceleration0To100: num(r.acceleration_0_100_s),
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
    if (q.make) {
      params.push(q.make);
      where.push(`b.slug = $${params.length}`);
    }
    if (q.year) {
      params.push(q.year);
      where.push(`py.model_year = $${params.length}`);
    }
    if (q.minLevel) {
      params.push(q.minLevel);
      where.push(`${EFFECTIVE_LEVEL_SQL} >= $${params.length}`);
    }
    /* Free text over the three names a visitor types: the marque, the model and
       the trim. ILIKE keeps "civic" finding "Civic Type R" without a search index. */
    if (q.q && q.q.trim()) {
      params.push(`%${q.q.trim()}%`);
      where.push(
        `(b.name ILIKE $${params.length} OR vm.name ILIKE $${params.length} OR t.name ILIKE $${params.length})`,
      );
    }
    if (q.body) {
      params.push(q.body);
      where.push(`lower(vm.body_style) = $${params.length}`);
    }
    if (q.market) {
      params.push(q.market);
      where.push(`mk.code = $${params.length}`);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = await this.db.query<{ n: number }>(
      `SELECT count(*)::int AS n ${BASE_FROM} ${clause}`,
      params,
    );
    const rows = await this.db.query<SummaryRow>(
      `SELECT ${SUMMARY_COLUMNS} ${BASE_FROM} ${SUMMARY_JOINS} ${clause} ORDER BY b.name, vm.name, py.model_year DESC, t.name
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, q.take, q.skip],
    );
    /* The price band cannot narrow anything: no car in the catalogue has a price
       on record (prices live on parts listings, not on a vehicle). The response
       says so instead of returning an empty list that would read as "nothing
       matches" when the truth is "no price is recorded yet". */
    return {
      items: rows.map(toSummary),
      total: total[0].n,
      take: q.take,
      skip: q.skip,
      priceFilterIgnored: Boolean(q.price),
    };
  }

  async one(id: string): Promise<VehicleDetail> {
    const rows = await this.db.query<SummaryRow & Record<string, unknown>>(
      `SELECT ${SUMMARY_COLUMNS}, mk.code AS market, py.id AS production_year_id, t.id AS trim_id,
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
    };
  }
}

function num(v: unknown): number | null {
  return v === null || v === undefined ? null : Number(v);
}
