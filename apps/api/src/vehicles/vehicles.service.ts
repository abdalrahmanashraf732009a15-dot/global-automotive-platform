import { Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import { MediaService } from '../media/media.service';
import { ArabicNormalizer } from '../search/arabic-normalizer';
import { ListVehiclesDto } from './list-vehicles.dto';
import { VehicleDetail, VehicleList, VehicleSummary } from './vehicle.types';

import type {
  Brands,
  DataSources,
  Dimensions,
  Drivetrains,
  EngineConfigurations,
  Engines,
  MediaAssets,
  ProductionYears,
  Selectable,
  Transmissions,
  Trims,
  VehicleConfigurations,
  VehicleModels,
} from '@gap/db/src/db-types';

/**
 * Picture policy, by the reviewer's decision of 2026-12-10 (WhatsApp, 3:56 PM):
 * a picture generated inside this project may not stand in for a real
 * manufacturer's model, whatever its licence record allows. The licence record
 * proves where the file came from; it does not prove that the car design shown
 * in it is ours to publish, and the "illustrative" label does not fix that.
 * A generated picture is therefore servable only for an original fictional car,
 * which is why a brand id may be listed here. The catalogue holds no fictional
 * car yet, so this list is empty and no generated picture is served at all.
 * The media rows, the licence rows and the image files stay in the database for
 * the reviewer: this policy withholds them from the catalogue, it deletes
 * nothing.
 */
const FICTIONAL_BRAND_IDS: readonly string[] = [];

/**
 * The SQL predicate a picture has to satisfy to be served, given its licence
 * alias and the brands alias in scope. A generated picture needs its brand in
 * FICTIONAL_BRAND_IDS; every other licence type is served as before.
 */
function servablePictureSql(licenseAlias: string): string {
  if (FICTIONAL_BRAND_IDS.length === 0) {
    return `${licenseAlias}.license_type IS DISTINCT FROM 'project_generated'`;
  }
  const ids = FICTIONAL_BRAND_IDS.map((id) => `'${id}'::uuid`).join(', ');
  return `(${licenseAlias}.license_type IS DISTINCT FROM 'project_generated' OR b.id IN (${ids}))`;
}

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
                     JOIN asset_licenses li ON li.id = i.license_id
                     WHERE i.production_year_id = py.id AND (i.trim_id IS NULL OR i.trim_id = vc.trim_id)
                       AND i.status = 'published' AND license_is_approved(i.license_id)
                       AND ${servablePictureSql('li')}) THEN 1
    WHEN NOT EXISTS (SELECT 1 FROM vehicle_3d_models m
                     WHERE m.generation_id = py.generation_id AND (m.trim_id IS NULL OR m.trim_id = vc.trim_id)
                       AND m.status = 'published' AND license_is_approved(m.license_id)) THEN 2
    ELSE 5
  END)`;

/* `generations` is LEFT because a row may be imported without one: 0053 lets a
   production year carry its own model and a `generation_status` of 'missing'. An
   inner join here would drop every such car from the catalogue, which is exactly
   the car the importer kept. The model therefore comes from the generation when
   there is one and from the production year otherwise. */
const BASE_FROM = `
FROM vehicle_configurations vc
JOIN trims t ON t.id = vc.trim_id
JOIN production_years py ON py.id = t.production_year_id
LEFT JOIN generations g ON g.id = py.generation_id
JOIN vehicle_models vm ON vm.id = COALESCE(g.model_id, py.model_id)
JOIN brands b ON b.id = vm.brand_id
JOIN markets mk ON mk.id = py.market_id`;

const SUMMARY_COLUMNS = `
vc.id, b.name AS make, b.slug AS make_slug, vm.name AS model, vm.slug AS model_slug,
py.model_year AS year, t.name AS trim, vm.body_style, vm.segment,
vc.content_level AS stored_level, ${EFFECTIVE_LEVEL_SQL} AS effective_level, vc.verification_status,
e.name AS engine_name, e.displacement_cc, e.fuel_type, e.cylinders,
ec.power_hp, ec.power_kw, ec.torque_nm,
tr.type AS trans_type, tr.gears, dt.name AS drive_name,
vc.acceleration_0_100_s, vc.seats, vc.doors, vc.top_speed_kmh,
d.length_mm, d.width_mm, d.height_mm, d.wheelbase_mm,
img.storage_key AS image_key, img.alt_text AS image_alt, img.license_type AS image_license_type`;

/* The joins the summary columns read. 0047 makes the three powertrain references
   nullable, so an inner join here would drop a configuration that states no
   engine, transmission or drivetrain: the row exists, the specification does not.
   LEFT keeps the row and lets those columns arrive NULL, which is what the card
   draws — the fields the record carries and nothing else. Dimensions ride along
   the same way: the compare board reads the list, and its dimensions rows could
   never print while the figures lived only on the detail answer. */
const SUMMARY_JOINS = `
LEFT JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
LEFT JOIN engines e ON e.id = ec.engine_id
LEFT JOIN transmissions tr ON tr.id = vc.transmission_id
LEFT JOIN drivetrains dt ON dt.id = vc.drivetrain_id
LEFT JOIN dimensions d ON d.vehicle_configuration_id = vc.id`;

/* The joins a filter or an order can read, without the summary projection's
   picture work. Same nullable references as SUMMARY_JOINS, so the same LEFT: an
   empty filter keeps a configuration whose powertrain row is absent, while an
   explicit filter on one still excludes it, because a comparison with NULL is not
   true. Phase one of the list needs them because the free-text, fuel, transmission
   and power-order clauses all read those tables. */
const FILTER_JOINS = `
LEFT JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
LEFT JOIN engines e ON e.id = ec.engine_id
LEFT JOIN transmissions tr ON tr.id = vc.transmission_id
LEFT JOIN drivetrains dt ON dt.id = vc.drivetrain_id
LEFT JOIN dimensions d ON d.vehicle_configuration_id = vc.id`;

/**
 * How many matching ids the catalogue search may hand back for one free-text
 * query. It is the search function's own page limit (search_catalog, migration
 * 0011); the catalogue's target is 2,000 trims, so this is the whole match set
 * with room to spare, and the list's own filters decide what survives it.
 */
/** The escape LIKE understands. A value's own `%`, `_` or `\\` is a character,
 *  never a wildcard: the visitor typed a body style, not a pattern. */
const LIKE_SPECIALS = /[%_\\]/g;

function escapeLike(value: string): string {
  return value.replace(LIKE_SPECIALS, (character) => `\\${character}`);
}

/** One shape for a repeated parameter: trimmed, lowercased, no empty value, no
 *  duplicate. Order is kept, because it is the order the caller wrote. */
function normaliseValues(values: string[]): string[] {
  const seen = new Set<string>();
  for (const raw of values) {
    const value = raw.trim().toLowerCase();
    if (value) seen.add(value);
  }
  return [...seen];
}

/** The catalogue page's six tabs, as the page itself computes them. "sporty"
 *  reads `/sport/` over the segment, so it includes "sports": the page has always
 *  behaved that way and this reproduces it rather than correcting it. */
const CATEGORY_SQL: Record<string, string> = {
  suv: "lower(vm.body_style) LIKE '%suv%'",
  sports: "lower(vm.segment) = 'sports'",
  luxury: "lower(vm.segment) = 'luxury'",
  electric: "lower(e.fuel_type) LIKE '%electric%'",
  sporty: "lower(vm.segment) LIKE '%sport%'",
  hybrid: "lower(e.fuel_type) LIKE '%hybrid%'",
};

const SEARCH_ID_CAP = 5000;

/**
 * The most terms one query may carry, the same cap the search route applies: a
 * query is a handful of words, and the cap stops a pasted paragraph turning into
 * a hundred-way match.
 */
const MAX_TERMS = 12;

/**
 * The orders this route accepts, as SQL. "make" is the catalogue order the list
 * has always used, so an absent sort changes nothing. Every other order puts the
 * rows that carry the figure first (NULLS LAST): a record that states no price
 * is not a car that costs zero, and sorting it to the top would say it was.
 */
const ORDER_BY: Record<string, string> = {
  make: 'b.name, vm.name, py.model_year DESC, t.name',
  'year-desc': 'py.model_year DESC NULLS LAST, b.name, vm.name, t.name',
  'year-asc': 'py.model_year ASC NULLS LAST, b.name, vm.name, t.name',
  'power-desc': 'ec.power_hp DESC NULLS LAST, b.name, vm.name, py.model_year DESC, t.name',
  'weight-asc': 'd.curb_weight_kg ASC NULLS LAST, b.name, vm.name, py.model_year DESC, t.name',
};

/* One image, or none: the primary published image for the production year (a
   trim-specific row wins over a generation-wide one) whose licence is approved
   by the same function the content-level rule uses. The join is LATERAL and
   LIMIT 1, so a car with several pictures yields one row and a car with no
   approved licence yields a null pair: the card draws its placeholder and no
   unlicensed picture is ever served. Shared by the list and the detail read, so
   both answer the picture question the same way. */
const IMAGE_JOIN = `
LEFT JOIN LATERAL (
  SELECT m.storage_key, m.alt_text, l.license_type
  FROM vehicle_images i
  JOIN media_assets m ON m.id = i.media_asset_id
  LEFT JOIN asset_licenses l ON l.id = i.license_id
  WHERE i.production_year_id = py.id AND (i.trim_id IS NULL OR i.trim_id = vc.trim_id)
    AND i.status = 'published' AND i.license_id IS NOT NULL AND license_is_approved(i.license_id)
    AND ${servablePictureSql('l')}
  ORDER BY i.is_primary DESC, i.sort_order, i.created_at
  LIMIT 1
) img ON true`;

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
  /* The model's own classification, which the markets page's category control
     lists. It has been NULL since 0001; 0041's import fills it (order 062). */
  segment: VehicleModels['segment'];
  stored_level: Selectable<VehicleConfigurations>['content_level'];
  effective_level: Selectable<VehicleConfigurations>['content_level'];
  /* The engine's own name, which the card's chip and the car page's sub-line
     print. Null when the record names none. */
  engine_name: Engines['name'];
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
  acceleration_0_100_s: Selectable<VehicleConfigurations>['acceleration_0_100_s'];
  /* Seats, doors and top speed, restored by 0041: the snapshot printed them and
     the import used to drop them, so moving the site onto the database lost
     them. Null means the record states none. */
  seats: Selectable<VehicleConfigurations>['seats'];
  doors: Selectable<VehicleConfigurations>['doors'];
  top_speed_kmh: Selectable<VehicleConfigurations>['top_speed_kmh'];
  /* The compare board's dimensions, NULL when the record states none. */
  length_mm: Dimensions['length_mm'];
  width_mm: Dimensions['width_mm'];
  height_mm: Dimensions['height_mm'];
  wheelbase_mm: Dimensions['wheelbase_mm'];
  /* The one licensed picture, as the storage key the media table holds, or null. */
  image_key: MediaAssets['storage_key'] | null;
  image_alt: MediaAssets['alt_text'] | null;
  /* 'project_generated' means an illustration made for this project, which the
     card has to say out loud; a photograph carries its own licence type. */
  image_license_type: string | null;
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
    segment: r.segment,
    storedContentLevel: r.stored_level,
    contentLevel: r.effective_level,
    verificationStatus: r.verification_status,
    engineName: r.engine_name,
    displacementCc: r.displacement_cc,
    fuelType: r.fuel_type,
    cylinders: r.cylinders,
    powerHp: num(r.power_hp),
    powerKw: num(r.power_kw),
    torqueNm: num(r.torque_nm),
    transmissionType: r.trans_type,
    transmissionGears: r.gears,
    drivetrainName: r.drive_name,
    acceleration0To100: num(r.acceleration_0_100_s),
    seats: r.seats,
    doors: r.doors,
    topSpeedKmh: r.top_speed_kmh,
    lengthMm: r.length_mm,
    widthMm: r.width_mm,
    heightMm: r.height_mm,
    wheelbaseMm: r.wheelbase_mm,
    imageKey: r.image_key,
    imageAlt: r.image_alt,
    imageIllustrative: r.image_license_type === 'project_generated',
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
    if (q.model) {
      /* A model slug is unique inside its brand, not across the catalogue (0046):
         Renault and Dacia both sell a Duster. `model` on its own therefore matches
         every brand's model with that slug, which is the honest answer; `make` is
         what narrows it to one brand. */
      params.push(q.model);
      where.push(`vm.slug = $${params.length}`);
    }
    if (q.year) {
      params.push(q.year);
      where.push(`py.model_year = $${params.length}`);
    }
    if (q.minLevel) {
      params.push(q.minLevel);
      where.push(`${EFFECTIVE_LEVEL_SQL} >= $${params.length}`);
    }
    /* Free text goes through the catalogue search this project already has
       (search_catalog, migration 0011) instead of a plain ILIKE. The query is
       folded and its Arabic synonyms expanded by the same ArabicNormalizer the
       search route uses, and the database matches it with pg_trgm and unaccent
       against the ix_search_* indexes, so "تويوتا", "toyota" and a misspelled
       "toiota" reach the same rows, and the Arabic names in `translations` are
       read as well as the Latin ones. The ids it returns are intersected with the
       filters below, so the page, the total and the order all stay this list's
       own. A query that folds away to nothing ("؟؟", a lone diacritic) matches
       nothing rather than everything. */
    if (q.q && q.q.trim()) {
      const expansion = ArabicNormalizer.expandSynonyms(ArabicNormalizer.normalize(q.q));
      const terms = expansion.terms
        .map((term) => term.replace(/[%_\\]/g, '').trim())
        .filter((term) => term.length > 0)
        .slice(0, MAX_TERMS);
      if (terms.length === 0 && expansion.concepts.length === 0) {
        where.push('false');
      } else {
        params.push(terms);
        const termsAt = params.length;
        params.push(expansion.concepts);
        const conceptsAt = params.length;
        params.push(SEARCH_ID_CAP);
        where.push(
          `vc.id IN (SELECT entity_id FROM search_catalog($${termsAt}::text[], $${conceptsAt}::text[], 'vehicles', $${params.length}))`,
        );
      }
    }
    if (q.body) {
      params.push(q.body);
      where.push(`lower(vm.body_style) = $${params.length}`);
    }
    if (q.fuel) {
      params.push(q.fuel.trim().toLowerCase());
      where.push(`lower(e.fuel_type) = $${params.length}`);
    }
    if (q.transmission) {
      params.push(q.transmission.trim().toLowerCase());
      where.push(`lower(tr.type) = $${params.length}`);
    }
    /* The catalogue page's filters. Each one keeps the meaning it has in the
       browser today; none of them narrows a single page, because there is no page
       in the browser any more. */
    if (q.bodyLike !== undefined) {
      const values = normaliseValues(q.bodyLike);
      if (values.length) {
        const parts: string[] = [];
        for (const value of values) {
          params.push(`%${escapeLike(value)}%`);
          parts.push(`lower(vm.body_style) LIKE $${params.length}`);
        }
        where.push(`(${parts.join(' OR ')})`);
      }
    }
    if (q.fuelAny !== undefined) {
      const values = normaliseValues(q.fuelAny);
      if (values.length) {
        params.push(values);
        where.push(`lower(e.fuel_type) = ANY($${params.length}::text[])`);
      }
    }
    if (q.transmissionAny !== undefined) {
      const values = normaliseValues(q.transmissionAny);
      if (values.length) {
        params.push(values);
        where.push(`lower(tr.type) = ANY($${params.length}::text[])`);
      }
    }
    if (q.yearFrom !== undefined) {
      params.push(q.yearFrom);
      where.push(`py.model_year >= $${params.length}`);
    }
    if (q.yearTo !== undefined) {
      params.push(q.yearTo);
      where.push(`py.model_year <= $${params.length}`);
    }
    if (q.minPower !== undefined && q.minPower > 0) {
      params.push(q.minPower);
      where.push(`coalesce(ec.power_hp, 0) >= $${params.length}`);
    }
    if (q.drivetrainAny !== undefined) {
      const values = normaliseValues(q.drivetrainAny);
      if (values.length) {
        params.push(values);
        where.push(`lower(dt.name) = ANY($${params.length}::text[])`);
      }
    }
    if (q.minSeats !== undefined) {
      params.push(q.minSeats);
      where.push(`vc.seats >= $${params.length}`);
    }
    if (q.doors !== undefined) {
      params.push(q.doors);
      where.push(`vc.doors = $${params.length}`);
    }
    if (q.category && CATEGORY_SQL[q.category]) {
      where.push(`(${CATEGORY_SQL[q.category]})`);
    }
    /* Egypt only (order 060 WP55): the catalogue has one market, so this route has
       no market dimension at all. The parameter is not read here, so ?market=SA and
       ?market=AE answer with the same catalogue as ?market=EG, and the DTO keeps the
       field only so an old link is answered instead of refused. What makes the
       catalogue Egyptian is its records (WP58), not a filter over somebody else's:
       the seeded records still carry the markets they were sourced in (US and EU),
       and forcing `mk.code = 'EG'` here would empty the catalogue until the Egyptian
       dataset lands. */
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    /* Two phases, one statement, one round trip.

       Phase one picks the page: the ids of the rows that match, in catalogue
       order, with the total riding along as a window over the same filtered
       set. It touches no picture, no licence and no content-level subquery, so
       it is a plain join, a sort and a limit.

       Phase two projects the summary columns for those rows only. The picture
       lookup and the two EXISTS subqueries inside EFFECTIVE_LEVEL_SQL then run
       once per row of the page instead of once per row of the catalogue: at
       1,200 configurations that is 20 lateral joins instead of 1,200.

       MATERIALIZED is what keeps the phases apart; without it the planner is
       free to inline the CTE and run the lateral join over the whole table
       again. A page past the end returns no rows at all, and then the total is
       read on its own rather than reported as zero. */
    const order = ORDER_BY[q.sort] ?? ORDER_BY.make;
    /* A unique column last, only when the caller asks for it: without it two rows
       tied on every ordered column can trade places between two requests, and a
       page boundary then repeats one and loses another. The shared order map is
       untouched, so no other caller's sequence changes. */
    const pageOrder = q.stableOrder ? `${order}, vc.id` : order;
    const rows = await this.db.query<SummaryRow & { total_count: string }>(
      `WITH page AS MATERIALIZED (
         SELECT vc.id, row_number() OVER (ORDER BY ${pageOrder}) AS rn, count(*) OVER () AS total_count
         ${BASE_FROM} ${FILTER_JOINS} ${clause}
         ORDER BY ${pageOrder}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}
       )
       SELECT ${SUMMARY_COLUMNS}, page.total_count
       ${BASE_FROM} ${SUMMARY_JOINS} ${IMAGE_JOIN}
       JOIN page ON page.id = vc.id
       ORDER BY page.rn`,
      [...params, q.take, q.skip],
    );
    const total = rows.length
      ? Number(rows[0].total_count)
      : (
          await this.db.query<{ n: number }>(
            `SELECT count(*)::int AS n ${BASE_FROM} ${FILTER_JOINS} ${clause}`,
            params,
          )
        )[0].n;
    /* No price in the answer and no price filter (order 060 WP56). A band, a
       currency or an old band name that arrives on a link is ignored rather than
       narrowing the list, because the catalogue publishes no amount to compare. */
    return {
      items: rows.map(toSummary),
      total,
      take: q.take,
      skip: q.skip,
    };
  }

  async one(id: string): Promise<VehicleDetail> {
    const rows = await this.db.query<
      SummaryRow &
        Record<string, unknown> & {
          /* 0047: the three references the LEFT JOINs can leave NULL, typed from
             the generated schema rather than from the index signature. */
          trans_code: Transmissions['code'] | null;
          trans_name: Transmissions['name'];
          drive_code: Drivetrains['code'] | null;
        }
    >(
      `SELECT ${SUMMARY_COLUMNS}, py.id AS production_year_id, t.id AS trim_id,
              e.name AS engine_name, e.layout, e.cylinders, e.displacement_cc, e.aspiration, e.fuel_type,
              ec.power_hp, ec.power_kw, ec.torque_nm, ec.max_rpm, ec.emissions_standard,
              tr.code AS trans_code, tr.type AS trans_type, tr.gears, tr.name AS trans_name,
              dt.code AS drive_code, dt.name AS drive_name,
              d.curb_weight_kg, d.cargo_volume_l, d.fuel_tank_l,
              ds.name AS source_name, ds.url AS source_url, ds.retrieved_at AS source_retrieved
       ${BASE_FROM}
       ${SUMMARY_JOINS}
       LEFT JOIN data_sources ds ON ds.id = vc.source_id
       ${IMAGE_JOIN}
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
    /* Cargo and tank count too: a record stating only those two used to
       answer dimensions: null and lose figures it actually carries. */
    const hasDimensions =
      r.length_mm !== null ||
      r.width_mm !== null ||
      r.height_mm !== null ||
      r.wheelbase_mm !== null ||
      r.curb_weight_kg !== null ||
      r.cargo_volume_l !== null ||
      r.fuel_tank_l !== null;
    return {
      ...toSummary(r),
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
