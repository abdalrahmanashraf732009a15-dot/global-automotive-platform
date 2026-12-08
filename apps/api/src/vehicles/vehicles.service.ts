import { Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import { MediaService } from '../media/media.service';
import { ListVehiclesDto } from './list-vehicles.dto';
import {
  VehicleCompleteness,
  VehicleBrandList,
  VehicleDetail,
  VehicleList,
  VehicleMarketList,
  VehiclePrice,
  VehicleSpec,
  VehicleSummary,
} from './vehicle.types';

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

/**
 * Since 0006 a configuration may carry no engine, no transmission and no drivetrain: a row
 * the manufacturer's page only partly describes. Every component join is therefore LEFT, and
 * `powertrain_state` says which of the three the source published. An inner join here would
 * silently drop 37 of the 82 imported rows from the catalogue.
 */
const BASE_FROM = `
FROM vehicle_configurations vc
JOIN trims t ON t.id = vc.trim_id
JOIN production_years py ON py.id = t.production_year_id
JOIN generations g ON g.id = py.generation_id
JOIN vehicle_models vm ON vm.id = g.model_id
JOIN brands b ON b.id = vm.brand_id
JOIN markets mk ON mk.id = py.market_id
LEFT JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
LEFT JOIN engines e ON e.id = ec.engine_id
LEFT JOIN transmissions tr ON tr.id = vc.transmission_id
LEFT JOIN drivetrains dt ON dt.id = vc.drivetrain_id
LEFT JOIN LATERAL (
  SELECT count(*) FILTER (WHERE s.value_state = 'value')::int AS known, count(*)::int AS total
  FROM vehicle_specifications s WHERE s.vehicle_configuration_id = vc.id
) sp ON true
LEFT JOIN LATERAL (
  -- The cheapest price a card may show, official before dealer: a distributor's figure never
  -- stands in for the brand's own. is_starting travels with it so the card can say "from".
  SELECT p.currency, p.amount_min, p.amount_max, p.price_kind, p.is_starting
  FROM vehicle_prices p
  WHERE p.vehicle_configuration_id = vc.id
  ORDER BY (p.price_kind = 'official') DESC, p.amount_min ASC NULLS LAST
  LIMIT 1
) pr ON true`;

const SUMMARY_COLUMNS = `
vc.id, b.name AS make, b.slug AS make_slug, b.name_ar AS make_name_ar,
vm.name AS model, vm.slug AS model_slug, vm.name_ar AS model_name_ar,
py.model_year AS year, t.name AS variant, coalesce(t.body_style, vm.body_style) AS body_style,
vc.powertrain_state, vc.content_level AS stored_level, ${EFFECTIVE_LEVEL_SQL} AS effective_level,
vc.verification_status, sp.known AS specs_known, sp.total AS specs_total,
pr.currency AS price_currency, pr.amount_min AS price_min, pr.amount_max AS price_max,
pr.price_kind, pr.is_starting`;

/**
 * Join projection over the catalogue tables; every column type comes from the
 * generated schema types (packages/db/src/generated/db-types.ts), nothing hand-typed.
 * effective_level is the SQL EFFECTIVE_LEVEL_SQL expression (same domain as content_level).
 */
type SummaryRow = Pick<Selectable<VehicleConfigurations>, 'id' | 'verification_status'> & {
  make: Brands['name'];
  make_slug: Brands['slug'];
  make_name_ar: string | null;
  model: VehicleModels['name'];
  model_slug: VehicleModels['slug'];
  model_name_ar: string | null;
  year: ProductionYears['model_year'];
  variant: Trims['name'];
  body_style: string | null;
  powertrain_state: string;
  stored_level: Selectable<VehicleConfigurations>['content_level'];
  effective_level: Selectable<VehicleConfigurations>['content_level'];
  specs_known: number;
  specs_total: number;
  price_currency: string | null;
  price_min: string | null;
  price_max: string | null;
  price_kind: string | null;
  is_starting: boolean | null;
};

function toSummary(r: SummaryRow): VehicleSummary {
  return {
    id: r.id,
    make: r.make,
    makeSlug: r.make_slug,
    makeNameAr: r.make_name_ar,
    model: r.model,
    modelSlug: r.model_slug,
    modelNameAr: r.model_name_ar,
    year: r.year,
    variant: r.variant,
    bodyStyle: r.body_style,
    powertrainState: r.powertrain_state,
    storedContentLevel: r.stored_level,
    contentLevel: r.effective_level,
    verificationStatus: r.verification_status,
    specsKnown: r.specs_known,
    specsTotal: r.specs_total,
    ...(r.price_currency === null
      ? {}
      : {
          startingPrice: {
            currency: r.price_currency,
            amountMin: r.price_min === null ? null : Number(r.price_min),
            amountMax: r.price_max === null ? null : Number(r.price_max),
            priceKind: r.price_kind ?? 'official',
            isStarting: r.is_starting === true,
          },
        }),
  };
}

const ORDER_BY: Record<string, string> = {
  relevance: 'b.name, vm.name, py.model_year DESC NULLS LAST, t.name NULLS LAST',
  make: 'b.name, vm.name, py.model_year DESC NULLS LAST, t.name NULLS LAST',
  year_desc: 'py.model_year DESC NULLS LAST, b.name, vm.name, t.name NULLS LAST',
  year_asc: 'py.model_year ASC NULLS LAST, b.name, vm.name, t.name NULLS LAST',
};

@Injectable()
export class VehiclesService {
  constructor(
    private readonly db: Db,
    private readonly media: MediaService,
  ) {}

  async list(q: ListVehiclesDto): Promise<VehicleList> {
    // One builder for the list and for the facet counts, so a facet answers the same question the
    // list does. A facet counts the rows that would match if that one dimension were not set:
    // excluding the dimension it counts is what makes "SUV (24)" true on a page already narrowed
    // by year, instead of a number copied from the unfiltered catalogue.
    const build = (exclude?: 'bodyStyle' | 'year') => {
      // The market decides what is visible. A row belongs to the default catalogue only when its
      // market is in scope (markets.in_scope), so a car from a market outside the launch stays in
      // the database but is not listed, counted or faceted, whatever else is asked. An explicit
      // market filter narrows inside that scope; it cannot widen it.
      const where: string[] = ['mk.in_scope = true'];
      const params: unknown[] = [];
      const bind = (value: unknown): string => {
        params.push(value);
        return `$${params.length}`;
      };

      // A score, not just a filter: "Corolla" must come before "Corolla Cross", and a query
      // that matches the model exactly must beat one that matches it as a substring.
      let relevance: string | null = null;
      if (q.q) {
        const needle = `normalize_search(${bind(q.q)})`;
        // Two ways to match, both indexable through the GIN trigram indexes: a substring match
        // for a partial name, and the pg_trgm `%` operator for the misspellings a substring
        // cannot catch ("كورلا" for "كورولا", "corola" for "corolla").
        where.push(
          `(normalize_search(b.name) LIKE '%' || ${needle} || '%'
            OR normalize_search(vm.name) LIKE '%' || ${needle} || '%'
            OR normalize_search(coalesce(t.name, '')) LIKE '%' || ${needle} || '%'
            OR normalize_search(coalesce(b.name_ar, '')) LIKE '%' || ${needle} || '%'
            OR normalize_search(coalesce(vm.name_ar, '')) LIKE '%' || ${needle} || '%'
            OR normalize_search(b.name) % ${needle}
            OR normalize_search(vm.name) % ${needle}
            OR normalize_search(coalesce(b.name_ar, '')) % ${needle}
            OR normalize_search(coalesce(vm.name_ar, '')) % ${needle}
            OR normalize_search(coalesce(t.name, '')) % ${needle})`,
        );
        relevance = `GREATEST(
          CASE WHEN normalize_search(vm.name) = ${needle} THEN 1.0 ELSE 0 END,
          CASE WHEN normalize_search(b.name) = ${needle} THEN 0.95 ELSE 0 END,
          CASE WHEN normalize_search(vm.name) LIKE ${needle} || '%' THEN 0.9 ELSE 0 END,
          CASE WHEN normalize_search(b.name) LIKE ${needle} || '%' THEN 0.85 ELSE 0 END,
          CASE WHEN normalize_search(coalesce(vm.name_ar, '')) = ${needle} THEN 1.0 ELSE 0 END,
          CASE WHEN normalize_search(coalesce(b.name_ar, '')) = ${needle} THEN 0.95 ELSE 0 END,
          CASE WHEN normalize_search(coalesce(vm.name_ar, '')) LIKE ${needle} || '%' THEN 0.9 ELSE 0 END,
          similarity(normalize_search(coalesce(vm.name_ar, '')), ${needle}),
          similarity(normalize_search(coalesce(b.name_ar, '')), ${needle}),
          similarity(normalize_search(vm.name), ${needle}),
          similarity(normalize_search(b.name), ${needle}),
          similarity(normalize_search(coalesce(t.name, '')), ${needle}) * 0.9
        )`;
      }
      if (q.make) where.push(`b.slug = ${bind(q.make)}`);
      if (q.year && exclude !== 'year') where.push(`py.model_year = ${bind(q.year)}`);
      if (q.market) where.push(`mk.code = ${bind(q.market.toUpperCase())}`);
      // Exact, not a substring: the column holds one member of the closed set, and a substring
      // match on "SUV" would also return every row the vocabulary folded into it from a longer
      // printed string. A row with no body style stores null and matches nothing here.
      if (q.bodyStyle && exclude !== 'bodyStyle')
        where.push(
          `lower(coalesce(t.body_style, vm.body_style, '')) = lower(${bind(q.bodyStyle)})`,
        );
      if (q.fuel) where.push(`e.fuel_type = ${bind(q.fuel)}`);
      if (q.transmission) where.push(`tr.type = ${bind(q.transmission)}`);
      if (q.drivetrain) where.push(`dt.code = ${bind(q.drivetrain)}`);
      if (q.minLevel) where.push(`${EFFECTIVE_LEVEL_SQL} >= ${bind(q.minLevel)}`);

      return {
        params,
        relevance,
        clause: where.length ? `WHERE ${where.join(' AND ')}` : '',
      };
    };

    const main = build();
    const total = await this.db.query<{ n: number }>(
      `SELECT count(*)::int AS n ${BASE_FROM} ${main.clause}`,
      main.params,
    );
    const order =
      (q.sort ?? 'relevance') === 'relevance' && main.relevance
        ? `${main.relevance} DESC, ${ORDER_BY.relevance}`
        : (ORDER_BY[q.sort] ?? ORDER_BY.relevance);
    // take 0 is a caller that wants the counts and not the rows: the page uses it to render its
    // filters from the facets while the list itself streams. The items query is skipped rather
    // than run and discarded.
    const rows: SummaryRow[] =
      q.take === 0
        ? []
        : await this.db.query<SummaryRow>(
            `SELECT ${SUMMARY_COLUMNS} ${BASE_FROM} ${main.clause} ORDER BY ${order}
             LIMIT $${main.params.length + 1} OFFSET $${main.params.length + 2}`,
            [...main.params, q.take, q.skip],
          );

    const body = build('bodyStyle');
    const bodyRows = await this.db.query<{ v: string | null; n: number }>(
      `SELECT coalesce(t.body_style, vm.body_style) AS v, count(*)::int AS n
         ${BASE_FROM} ${body.clause} GROUP BY 1 ORDER BY 2 DESC, 1`,
      body.params,
    );
    const year = build('year');
    const yearRows = await this.db.query<{ v: number | null; n: number }>(
      `SELECT py.model_year AS v, count(*)::int AS n
         ${BASE_FROM} ${year.clause} GROUP BY 1 ORDER BY 1`,
      year.params,
    );

    let marketStatus: VehicleList['marketStatus'];
    if (q.market) {
      const m = await this.db.query<{ in_scope: boolean; trims: number }>(
        `SELECT mk.in_scope, count(t.id)::int AS trims
           FROM markets mk
           LEFT JOIN production_years py ON py.market_id = mk.id
           LEFT JOIN trims t ON t.production_year_id = py.id
          WHERE mk.code = $1 GROUP BY mk.in_scope`,
        [q.market.toUpperCase()],
      );
      marketStatus =
        !m[0] || !m[0].in_scope ? 'unavailable' : m[0].trims === 0 ? 'no_data' : 'available';
    }

    return {
      ...(marketStatus ? { marketStatus } : {}),
      items: rows.map(toSummary),
      total: total[0].n,
      take: q.take,
      skip: q.skip,
      facets: {
        bodyStyle: bodyRows
          .filter((r) => r.v !== null)
          .map((r) => ({ value: r.v as string, count: r.n })),
        bodyStyleMissing: bodyRows.filter((r) => r.v === null).reduce((sum, r) => sum + r.n, 0),
        year: yearRows
          .filter((r) => r.v !== null)
          .map((r) => ({ value: r.v as number, count: r.n })),
        yearMissing: yearRows.filter((r) => r.v === null).reduce((sum, r) => sum + r.n, 0),
      },
    };
  }

  /** Every market the catalogue knows, with the counts that say whether it holds anything.
   *  A market with no rows is still returned, because the filter must show the scope; it is
   *  returned with hasData false so the interface can say "listed, no data yet" instead of
   *  implying coverage the catalogue does not have. */
  async markets(): Promise<VehicleMarketList> {
    const rows = await this.db.query<{
      code: string;
      name: string;
      notes: string | null;
      in_scope: boolean;
      models: number;
      trims: number;
    }>(
      `SELECT mk.code, mk.name, mk.notes, mk.in_scope,
              count(DISTINCT vm.id)::int AS models,
              count(DISTINCT t.id)::int AS trims
         FROM markets mk
         LEFT JOIN production_years py ON py.market_id = mk.id
         LEFT JOIN trims t ON t.production_year_id = py.id
         LEFT JOIN generations g ON g.id = py.generation_id
         LEFT JOIN vehicle_models vm ON vm.id = g.model_id
        GROUP BY mk.code, mk.name, mk.notes, mk.in_scope
        ORDER BY (count(DISTINCT t.id) = 0), mk.name`,
    );
    return {
      markets: rows.map((r) => ({
        code: r.code,
        name: r.name,
        notes: r.notes,
        inScope: r.in_scope,
        hasData: r.trims > 0,
        models: r.models,
        trims: r.trims,
      })),
    };
  }

  /** The makes the catalogue actually holds rows for, with counts. The make filter is built
   *  from this, not from the makes visible on the current page: a brand whose cars all sit
   *  past the first page is still a brand in the catalogue. */
  async brands(): Promise<VehicleBrandList> {
    const rows = await this.db.query<{ slug: string; name: string; models: number; trims: number }>(
      `SELECT b.slug, b.name,
              count(DISTINCT vm.id)::int AS models,
              count(DISTINCT t.id)::int AS trims
         FROM brands b
         JOIN vehicle_models vm ON vm.brand_id = b.id
         JOIN generations g ON g.model_id = vm.id
         JOIN production_years py ON py.generation_id = g.id
         JOIN trims t ON t.production_year_id = py.id
         JOIN vehicle_configurations vc ON vc.trim_id = t.id
         JOIN markets mk ON mk.id = py.market_id
        WHERE mk.in_scope = true
        GROUP BY b.slug, b.name
        ORDER BY b.name`,
    );
    return { brands: rows };
  }

  async one(id: string): Promise<VehicleDetail> {
    const rows = await this.db.query<SummaryRow & Record<string, unknown>>(
      `SELECT ${SUMMARY_COLUMNS}, mk.code AS market, py.id AS production_year_id, t.id AS trim_id,
              e.name AS engine_name, e.layout, e.cylinders, e.displacement_cc, e.aspiration, e.fuel_type,
              ec.power_hp, ec.power_ps, ec.power_kw, ec.torque_nm, ec.torque_basis, ec.torque_front_nm,
              ec.torque_rear_nm, ec.max_rpm, ec.emissions_standard, ec.electrification,
              tr.code AS trans_code, tr.type AS trans_type, tr.gears, tr.name AS trans_name,
              dt.code AS drive_code, dt.name AS drive_name,
              d.length_mm, d.width_mm, d.width_with_mirrors_mm, d.height_mm, d.wheelbase_mm,
              d.curb_weight_kg, d.cargo_volume_l, d.fuel_tank_l,
              ds.name AS source_name, ds.url AS source_url, ds.retrieved_at AS source_retrieved
       ${BASE_FROM}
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

    const specRows = await this.db.query<{
      code: string;
      name: string;
      unit: string | null;
      state: string;
      value_number: string | null;
      value_text: string | null;
      evidence: string | null;
      retrieved_at: string | null;
      source_url: string | null;
    }>(
      `SELECT d.code, d.name, d.unit, s.value_state AS state,
              s.value_number::text AS value_number, s.value_text, s.evidence,
              coalesce(s.retrieved_at, ds.retrieved_at)::text AS retrieved_at, ds.url AS source_url
         FROM vehicle_specifications s
         JOIN specification_definitions d ON d.id = s.definition_id
         LEFT JOIN data_sources ds ON ds.id = s.source_id
        WHERE s.vehicle_configuration_id = $1
        ORDER BY d.category NULLS LAST, d.code`,
      [id],
    );

    const priceRows = await this.db.query<{
      currency: string;
      amount_min: string | null;
      amount_max: string | null;
      price_kind: string;
      is_starting: boolean;
      retrieved_at: string | null;
    }>(
      `SELECT p.currency, p.amount_min::text, p.amount_max::text, p.price_kind, p.is_starting,
              coalesce(p.retrieved_at, ds.retrieved_at)::text AS retrieved_at
         FROM vehicle_prices p LEFT JOIN data_sources ds ON ds.id = p.source_id
        WHERE p.vehicle_configuration_id = $1
        ORDER BY p.price_kind, p.currency`,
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

    const specs: VehicleSpec[] = specRows.map((s) => ({
      code: s.code,
      name: s.name,
      unit: s.unit,
      state: s.state,
      valueNumber: s.value_number === null ? null : Number(s.value_number),
      valueText: s.value_text,
      evidence: s.evidence,
      retrievedAt: s.retrieved_at,
      sourceUrl: s.source_url,
    }));

    const completeness: VehicleCompleteness = {
      value: 0,
      unavailable: 0,
      not_recorded: 0,
      unknown: 0,
      not_applicable: 0,
      total: specs.length,
    };
    for (const s of specs) {
      if (s.state in completeness) completeness[s.state as keyof VehicleCompleteness] += 1;
    }

    const prices: VehiclePrice[] = priceRows.map((p) => ({
      currency: p.currency,
      amountMin: p.amount_min === null ? null : Number(p.amount_min),
      amountMax: p.amount_max === null ? null : Number(p.amount_max),
      priceKind: p.price_kind,
      isStarting: p.is_starting === true,
      retrievedAt: p.retrieved_at,
    }));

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
        powerPs: num(r.power_ps),
        powerKw: num(r.power_kw),
        torqueNm: num(r.torque_nm),
        torqueBasis: r.torque_basis,
        torqueFrontNm: num(r.torque_front_nm),
        torqueRearNm: num(r.torque_rear_nm),
        maxRpm: r.max_rpm,
        emissionsStandard: r.emissions_standard,
        electrification: r.electrification,
      },
      transmission: r.trans_code
        ? { code: r.trans_code, type: r.trans_type, gears: r.gears, name: r.trans_name }
        : null,
      drivetrain: r.drive_code ? { code: r.drive_code, name: r.drive_name } : {},
      dimensions: hasDimensions
        ? {
            lengthMm: r.length_mm,
            widthMm: r.width_mm,
            widthWithMirrorsMm: r.width_with_mirrors_mm,
            heightMm: r.height_mm,
            wheelbaseMm: r.wheelbase_mm,
            curbWeightKg: r.curb_weight_kg,
            cargoVolumeL: r.cargo_volume_l,
            fuelTankL: num(r.fuel_tank_l),
          }
        : null,
      sources: extraSources.map((s) => ({ name: s.name, url: s.url, retrievedAt: s.retrieved_at })),
      media: images,
      specs,
      completeness,
      prices,
    };
  }
}

function num(v: unknown): number | null {
  return v === null || v === undefined ? null : Number(v);
}
