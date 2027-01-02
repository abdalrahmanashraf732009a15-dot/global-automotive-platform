import { Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import { MediaService } from '../media/media.service';
import { ArabicNormalizer } from '../search/arabic-normalizer';
import { ListVehiclesDto } from './list-vehicles.dto';
import { isGeneratedLicenseType } from './image-display';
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
  const normalised = `trim(both '_' from regexp_replace(lower(coalesce(${licenseAlias}.license_type, '')), '[^a-z0-9]+', '_', 'g'))`;
  const notGenerated = `${normalised} NOT IN ('project_generated', 'generated_image')`;
  if (FICTIONAL_BRAND_IDS.length === 0) return notGenerated;
  const ids = FICTIONAL_BRAND_IDS.map((id) => `'${id}'::uuid`).join(', ');
  return `(${notGenerated} OR b.id IN (${ids}))`;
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
                     JOIN media_assets mi ON mi.id = i.media_asset_id
                     JOIN asset_licenses li ON li.id = i.license_id
                     WHERE i.production_year_id = py.id AND (i.trim_id IS NULL OR i.trim_id = vc.trim_id)
                       AND i.status = 'published' AND i.display_status = 'displayed'
                       AND mi.display_status = 'displayed' AND license_is_approved(i.license_id)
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
JOIN brands b ON b.id = vm.brand_id AND b.is_active
JOIN manufacturers mfr ON mfr.id = b.manufacturer_id AND mfr.is_active
JOIN markets mk ON mk.id = py.market_id`;

const SUMMARY_COLUMNS = `
vc.id, b.name AS make, b.slug AS make_slug, vm.name AS model, vm.slug AS model_slug,
py.model_year AS year, t.name AS trim, vm.body_style, vm.body_subtype, vm.segment,
vc.content_level AS stored_level, ${EFFECTIVE_LEVEL_SQL} AS effective_level, vc.verification_status,
e.name AS engine_name, e.displacement_cc, e.fuel_type, e.cylinders,
ec.power_hp, ec.power_kw, ec.power_ps, ec.power_basis, ec.torque_nm, ec.torque_basis,
ec.electrification,
tr.type AS trans_type, tr.gears, tr.transmission_code, dt.name AS drive_name, dt.drivetrain_code,
vc.acceleration_0_100_s, vc.seats, vc.doors, vc.top_speed_kmh,
d.length_mm, d.width_body_mm, d.width_with_mirrors_mm, d.width_mirrors_state, d.height_mm, d.wheelbase_mm,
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
  AND ec.verification_status NOT IN ('rejected', 'deprecated')
LEFT JOIN engines e ON e.id = ec.engine_id
LEFT JOIN transmissions tr ON tr.id = vc.transmission_id
LEFT JOIN drivetrains dt ON dt.id = vc.drivetrain_id
LEFT JOIN dimensions d ON d.vehicle_configuration_id = vc.id
  AND d.verification_status NOT IN ('rejected', 'deprecated')`;

/* The joins a filter or an order can read, without the summary projection's
   picture work. Same nullable references as SUMMARY_JOINS, so the same LEFT: an
   empty filter keeps a configuration whose powertrain row is absent, while an
   explicit filter on one still excludes it, because a comparison with NULL is not
   true. Phase one of the list needs them because the free-text, fuel, transmission
   and power-order clauses all read those tables. */
const FILTER_JOINS = `
LEFT JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
  AND ec.verification_status NOT IN ('rejected', 'deprecated')
LEFT JOIN engines e ON e.id = ec.engine_id
LEFT JOIN transmissions tr ON tr.id = vc.transmission_id
LEFT JOIN drivetrains dt ON dt.id = vc.drivetrain_id
LEFT JOIN dimensions d ON d.vehicle_configuration_id = vc.id
  AND d.verification_status NOT IN ('rejected', 'deprecated')`;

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

/* The catalogue page's six tabs. Canonical values only (0064 decision 6): the sporty tab is the sports
   segment exactly, never a substring over segment text, and fuel/body tabs
   read the canonical sets. */
const CATEGORY_SQL: Record<string, string> = {
  suv: "vm.body_style = 'suv'",
  sports: "vm.segment = 'sports'",
  luxury: "vm.segment = 'luxury'",
  electric: "e.fuel_type = 'electric'",
  sporty: "vm.segment = 'sports'",
  hybrid: "e.fuel_type IN ('hybrid', 'plug_in_hybrid')",
};

/* Written fuel map for filter input, so gasoline/Petrol are one filter. */
const FUEL_FILTER_MAP: Record<string, string> = {
  petrol: 'petrol',
  gasoline: 'petrol',
  gas: 'petrol',
  'petrol (gasoline)': 'petrol',
  diesel: 'diesel',
  hybrid: 'hybrid',
  phev: 'plug_in_hybrid',
  'plug-in hybrid': 'plug_in_hybrid',
  plug_in_hybrid: 'plug_in_hybrid',
  electric: 'electric',
  bev: 'electric',
  ev: 'electric',
  fcev: 'hydrogen_fuel_cell',
  hydrogen_fuel_cell: 'hydrogen_fuel_cell',
};
const canonicalFuel = (raw: string): string =>
  FUEL_FILTER_MAP[raw.trim().toLowerCase()] ?? raw.trim().toLowerCase();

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
    AND i.status = 'published' AND i.display_status = 'displayed'
    AND m.display_status = 'displayed'
    AND i.license_id IS NOT NULL AND license_is_approved(i.license_id)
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
  body_subtype: string | null;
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
  electrification: string | null;
  cylinders: Engines['cylinders'];
  power_hp: Selectable<EngineConfigurations>['power_hp'];
  power_kw: Selectable<EngineConfigurations>['power_kw'];
  torque_nm: Selectable<EngineConfigurations>['torque_nm'];
  power_ps: number | string | null;
  power_basis: string | null;
  torque_basis: string | null;
  trans_type: Transmissions['type'];
  gears: Transmissions['gears'];
  drive_name: Drivetrains['name'];
  transmission_code: string | null;
  drivetrain_code: string | null;
  acceleration_0_100_s: Selectable<VehicleConfigurations>['acceleration_0_100_s'];
  /* Seats, doors and top speed, restored by 0041: the snapshot printed them and
     the import used to drop them, so moving the site onto the database lost
     them. Null means the record states none. */
  seats: Selectable<VehicleConfigurations>['seats'];
  doors: Selectable<VehicleConfigurations>['doors'];
  top_speed_kmh: Selectable<VehicleConfigurations>['top_speed_kmh'];
  /* The compare board's dimensions, NULL when the record states none. */
  length_mm: Dimensions['length_mm'];
  width_body_mm: number | null;
  width_with_mirrors_mm: number | null;
  width_mirrors_state: string | null;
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
    bodySubtype: r.body_subtype,
    segment: r.segment,
    storedContentLevel: r.stored_level,
    contentLevel: r.effective_level,
    verificationStatus: r.verification_status,
    engineName: r.engine_name,
    displacementCc: r.displacement_cc,
    fuelType: r.fuel_type,
    electrification: r.electrification,
    cylinders: r.cylinders,
    powerHp: num(r.power_hp),
    powerKw: num(r.power_kw),
    torqueNm: num(r.torque_nm),
    powerPs: num(r.power_ps),
    powerBasis: r.power_basis,
    torqueBasis: r.torque_basis,
    transmissionType: r.trans_type,
    transmissionGears: r.gears,
    drivetrainName: r.drive_name,
    transmissionCode: r.transmission_code,
    drivetrainCode: r.drivetrain_code,
    acceleration0To100: num(r.acceleration_0_100_s),
    seats: r.seats,
    doors: r.doors,
    topSpeedKmh: r.top_speed_kmh,
    lengthMm: r.length_mm,
    widthMm: r.width_body_mm,
    widthBodyMm: r.width_body_mm,
    widthWithMirrorsMm: r.width_with_mirrors_mm,
    widthMirrorsState: r.width_mirrors_state,
    heightMm: r.height_mm,
    wheelbaseMm: r.wheelbase_mm,
    imageKey: r.image_key,
    imageAlt: r.image_alt,
    imageIllustrative: isGeneratedLicenseType(r.image_license_type),
  };
}

@Injectable()
export class VehiclesService {
  constructor(
    private readonly db: Db,
    private readonly media: MediaService,
  ) {}

  async list(q: ListVehiclesDto): Promise<VehicleList> {
    /* 0057/0063: the public catalogue serves active categories and
       configurations only; retired rows keep references, not listings. */
    /* A reviewer rejection/deprecation must actually remove the row from
       the public catalogue, not merely relabel it. Unverified stays
       listed and labelled; rejected/deprecated do not. */
    const where: string[] = [
      "vc.lifecycle = 'active'",
      "t.lifecycle = 'active'",
      "vc.verification_status NOT IN ('rejected', 'deprecated')",
    ];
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
      params.push(canonicalFuel(q.fuel));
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
      const values = [...new Set(normaliseValues(q.fuelAny).map(canonicalFuel))];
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
              d.curb_weight_kg, d.gross_weight_kg, d.cargo_volume_l, d.boot_capacity_l,
              d.fuel_tank_l, d.front_track_mm, d.rear_track_mm, d.ground_clearance_mm,
              d.payload_kg, d.towing_braked_kg, d.towing_unbraked_kg,
              d.pickup_bed_length_mm, d.pickup_bed_width_mm, d.pickup_bed_height_mm,
              d.approach_angle_deg, d.departure_angle_deg, d.breakover_angle_deg,
              vc.octane_rating, vc.octane_source_value, vc.octane_source_scale,
              vc.octane_converted, vc.consumption_city_l_per_100km,
              vc.consumption_highway_l_per_100km, vc.consumption_combined_l_per_100km,
              vc.fuel_consumption_km_per_l, vc.consumption_cycle,
              vc.battery_capacity_gross_kwh, vc.battery_capacity_usable_kwh,
              vc.electric_range_km, vc.electric_range_cycle,
              vc.charge_time_ac_hours, vc.charge_ac_power_kw,
              vc.charge_ac_soc_from_pct, vc.charge_ac_soc_to_pct,
              vc.charge_time_dc_minutes, vc.charge_dc_power_kw,
              vc.charge_dc_soc_from_pct, vc.charge_dc_soc_to_pct,
              vc.charging_conditions_note,
              vc.hydrogen_tank_capacity_kg, vc.hydrogen_tank_count,
              vc.hydrogen_storage_pressure_bar, vc.fuel_cell_power_kw,
              vc.hydrogen_range_km, vc.hydrogen_range_cycle,
              vc.hydrogen_consumption_kg_per_100km, vc.hydrogen_consumption_cycle,
              vc.hydrogen_refuel_time_minutes, vc.hydrogen_refuel_conditions,
              vc.front_suspension_type, vc.rear_suspension_type,
              vc.front_brake_type, vc.rear_brake_type,
              vc.tyre_size_front, vc.tyre_size_rear, vc.wheel_size_inches, vc.wheel_material,
              vc.airbag_count, vc.airbag_positions, vc.abs, vc.ebd, vc.esp_esc, vc.tcs,
              vc.blind_spot_monitoring, vc.lane_departure_warning,
              vc.adaptive_cruise_control, vc.camera_360, vc.parking_sensors,
              vc.parking_sensors_position, vc.isofix,
              vc.headlight_type, vc.daytime_running_lights,
              vc.instrument_screen_inches, vc.infotainment_screen_inches,
              vc.apple_carplay, vc.apple_carplay_connection,
              vc.android_auto, vc.android_auto_connection, vc.speaker_count,
              vc.audio_system_brand, vc.upholstery_material, vc.power_seats,
              vc.power_seats_scope, vc.air_conditioning_type,
              vc.rear_ac_vents,
              ds.name AS source_name, ds.url AS source_url, ds.retrieved_at AS source_retrieved
       ${BASE_FROM}
       ${SUMMARY_JOINS}
       LEFT JOIN data_sources ds ON ds.id = vc.source_id
       ${IMAGE_JOIN}
       WHERE vc.id = $1 AND vc.lifecycle = 'active' AND t.lifecycle = 'active'
         AND vc.verification_status NOT IN ('rejected', 'deprecated')`,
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
                       UNION SELECT ec.source_id FROM vehicle_configurations vc JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id AND ec.verification_status NOT IN ('rejected', 'deprecated') WHERE vc.id = $1
                       UNION SELECT source_id FROM dimensions WHERE vehicle_configuration_id = $1 AND verification_status NOT IN ('rejected', 'deprecated')
                       UNION SELECT source_id FROM vehicle_specifications WHERE vehicle_configuration_id = $1 AND verification_status NOT IN ('rejected', 'deprecated'))
       ORDER BY ds.name`,
      [id],
    );
    /* Per-field provenance is the source surface for individual values
       (0064 decision 1); the row-level sources above stay for compatibility
       and prove no single figure. */
    const fieldSources = await this.db.query<Record<string, unknown>>(
      `SELECT p.field_code, p.resolution_status, p.source_url,
              p.retrieved_at::text AS retrieved_at, p.evidence_text,
              p.measurement_definition, p.raw_value_text, p.raw_unit,
              p.official_check_kind, p.official_check_scope
         FROM field_provenance p
        WHERE p.is_active AND p.verification_status NOT IN ('rejected', 'deprecated') AND (
          (p.entity_type = 'vehicle_configuration' AND p.entity_id = $1)
          OR (p.entity_type = 'dimensions' AND p.entity_id IN
                (SELECT id FROM dimensions WHERE vehicle_configuration_id = $1 AND verification_status NOT IN ('rejected', 'deprecated')))
          OR (p.entity_type = 'engine_configuration' AND p.entity_id IN
                (SELECT vc.engine_configuration_id FROM vehicle_configurations vc
                   JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
                    AND ec.verification_status NOT IN ('rejected', 'deprecated')
                  WHERE vc.id = $1))
          OR (p.entity_type = 'vehicle_model' AND p.entity_id IN
                (SELECT COALESCE(g2.model_id, py2.model_id)
                   FROM vehicle_configurations vc2
                   JOIN trims t2 ON t2.id = vc2.trim_id
                   JOIN production_years py2 ON py2.id = t2.production_year_id
                   LEFT JOIN generations g2 ON g2.id = py2.generation_id
                  WHERE vc2.id = $1)))
        ORDER BY p.field_code`,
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
      r.width_body_mm !== null ||
      r.width_with_mirrors_mm !== null ||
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
        electrification: r.electrification,
        powerHp: num(r.power_hp),
        powerKw: num(r.power_kw),
        torqueNm: num(r.torque_nm),
        powerPs: num(r.power_ps),
        powerBasis: r.power_basis,
        torqueBasis: r.torque_basis,
        maxRpm: r.max_rpm,
        emissionsStandard: r.emissions_standard,
      },
      transmission: {
        code: r.trans_code,
        type: r.trans_type,
        transmissionCode: r.transmission_code,
        gears: r.gears,
        name: r.trans_name,
      },
      drivetrain: { code: r.drive_code, drivetrainCode: r.drivetrain_code, name: r.drive_name },
      dimensions: hasDimensions
        ? {
            lengthMm: r.length_mm,
            widthMm: r.width_body_mm,
            widthBodyMm: r.width_body_mm,
            widthWithMirrorsMm: r.width_with_mirrors_mm,
            widthMirrorsState: r.width_mirrors_state,
            heightMm: r.height_mm,
            wheelbaseMm: r.wheelbase_mm,
            curbWeightKg: r.curb_weight_kg,
            grossWeightKg: r.gross_weight_kg,
            cargoVolumeL: r.cargo_volume_l,
            bootCapacityL: r.boot_capacity_l,
            fuelTankL: num(r.fuel_tank_l),
            frontTrackMm: r.front_track_mm,
            rearTrackMm: r.rear_track_mm,
            groundClearanceMm: r.ground_clearance_mm,
            payloadKg: r.payload_kg,
            towingBrakedKg: r.towing_braked_kg,
            towingUnbrakedKg: r.towing_unbraked_kg,
            pickupBedLengthMm: r.pickup_bed_length_mm,
            pickupBedWidthMm: r.pickup_bed_width_mm,
            pickupBedHeightMm: r.pickup_bed_height_mm,
            approachAngleDeg: num(r.approach_angle_deg),
            departureAngleDeg: num(r.departure_angle_deg),
            breakoverAngleDeg: num(r.breakover_angle_deg),
          }
        : null,
      sources: extraSources.map((s) => ({ name: s.name, url: s.url, retrievedAt: s.retrieved_at })),
      specifications: qualifiedSpecifications(r),
      fieldSources: fieldSources.map((f) => ({
        fieldCode: f.field_code as string,
        resolutionStatus: f.resolution_status as string,
        sourceUrl: (f.source_url as string | null) ?? null,
        retrievedAt: (f.retrieved_at as string | null) ?? null,
        evidenceText: (f.evidence_text as string | null) ?? null,
        measurementDefinition: (f.measurement_definition as string | null) ?? null,
        rawValueText: (f.raw_value_text as string | null) ?? null,
        rawUnit: (f.raw_unit as string | null) ?? null,
        /* 0067: the specific official check behind a documented
           not_published_by_source resolution; null on a value record. */
        officialCheckKind: (f.official_check_kind as string | null) ?? null,
        officialCheckScope: (f.official_check_scope as string | null) ?? null,
      })),
      media: images,
    };
  }
}

const qualifiedCycle = (v: unknown): boolean => typeof v === 'string' && v !== 'not_stated';

/**
 * Qualified figures only (0064 decisions 3-5): a consumption/range figure
 * without a qualified cycle, a legacy battery capacity without a basis and
 * a charge time without power+SOC all arrive null, with the qualifier that
 * explains why beside them. Nothing is converted between cycles and no
 * gross/usable figure is derived from the other.
 */
function qualifiedSpecifications(r: Record<string, unknown>): Record<string, unknown> {
  const consumptionOk = qualifiedCycle(r.consumption_cycle);
  const rangeOk = qualifiedCycle(r.electric_range_cycle);
  const h2RangeOk = qualifiedCycle(r.hydrogen_range_cycle);
  const h2ConsumptionOk = qualifiedCycle(r.hydrogen_consumption_cycle);
  const chargeAcOk =
    r.charge_ac_power_kw != null &&
    r.charge_ac_soc_from_pct != null &&
    r.charge_ac_soc_to_pct != null;
  const chargeDcOk =
    r.charge_dc_power_kw != null &&
    r.charge_dc_soc_from_pct != null &&
    r.charge_dc_soc_to_pct != null;
  return {
    octaneRating: r.octane_rating ?? null,
    octaneSourceValue: num(r.octane_source_value),
    octaneSourceScale: r.octane_source_scale ?? null,
    octaneConverted: r.octane_converted ?? null,
    consumptionCityLPer100km: consumptionOk ? num(r.consumption_city_l_per_100km) : null,
    consumptionHighwayLPer100km: consumptionOk ? num(r.consumption_highway_l_per_100km) : null,
    consumptionCombinedLPer100km: consumptionOk ? num(r.consumption_combined_l_per_100km) : null,
    fuelConsumptionKmPerL: consumptionOk ? num(r.fuel_consumption_km_per_l) : null,
    consumptionCycle: r.consumption_cycle ?? null,
    batteryCapacityGrossKwh: num(r.battery_capacity_gross_kwh),
    batteryCapacityUsableKwh: num(r.battery_capacity_usable_kwh),
    electricRangeKm: rangeOk ? (r.electric_range_km as number | null) : null,
    electricRangeCycle: r.electric_range_cycle ?? null,
    chargeTimeAcHours: chargeAcOk ? num(r.charge_time_ac_hours) : null,
    chargeAcPowerKw: num(r.charge_ac_power_kw),
    chargeAcSocFromPct: r.charge_ac_soc_from_pct ?? null,
    chargeAcSocToPct: r.charge_ac_soc_to_pct ?? null,
    chargeTimeDcMinutes: chargeDcOk ? (r.charge_time_dc_minutes as number | null) : null,
    chargeDcPowerKw: num(r.charge_dc_power_kw),
    chargeDcSocFromPct: r.charge_dc_soc_from_pct ?? null,
    chargeDcSocToPct: r.charge_dc_soc_to_pct ?? null,
    chargingConditionsNote: r.charging_conditions_note ?? null,
    hydrogenTankCapacityKg: num(r.hydrogen_tank_capacity_kg),
    hydrogenTankCount: r.hydrogen_tank_count ?? null,
    hydrogenStoragePressureBar: r.hydrogen_storage_pressure_bar ?? null,
    fuelCellPowerKw: num(r.fuel_cell_power_kw),
    hydrogenRangeKm: h2RangeOk ? (r.hydrogen_range_km as number | null) : null,
    hydrogenRangeCycle: r.hydrogen_range_cycle ?? null,
    hydrogenConsumptionKgPer100km: h2ConsumptionOk
      ? num(r.hydrogen_consumption_kg_per_100km)
      : null,
    hydrogenConsumptionCycle: r.hydrogen_consumption_cycle ?? null,
    hydrogenRefuelTimeMinutes: num(r.hydrogen_refuel_time_minutes),
    hydrogenRefuelConditions: r.hydrogen_refuel_conditions ?? null,
    frontSuspensionType: r.front_suspension_type ?? null,
    rearSuspensionType: r.rear_suspension_type ?? null,
    frontBrakeType: r.front_brake_type ?? null,
    rearBrakeType: r.rear_brake_type ?? null,
    tyreSizeFront: r.tyre_size_front ?? null,
    tyreSizeRear: r.tyre_size_rear ?? null,
    wheelSizeInches: num(r.wheel_size_inches),
    wheelMaterial: r.wheel_material ?? null,
    airbagCount: r.airbag_count ?? null,
    airbagPositions: r.airbag_positions ?? null,
    abs: r.abs ?? null,
    ebd: r.ebd ?? null,
    espEsc: r.esp_esc ?? null,
    tcs: r.tcs ?? null,
    blindSpotMonitoring: r.blind_spot_monitoring ?? null,
    laneDepartureWarning: r.lane_departure_warning ?? null,
    adaptiveCruiseControl: r.adaptive_cruise_control ?? null,
    camera360: r.camera_360 ?? null,
    parkingSensors: r.parking_sensors ?? null,
    parkingSensorsPosition: r.parking_sensors_position ?? null,
    isofix: r.isofix ?? null,
    headlightType: r.headlight_type ?? null,
    daytimeRunningLights: r.daytime_running_lights ?? null,
    instrumentScreenInches: num(r.instrument_screen_inches),
    infotainmentScreenInches: num(r.infotainment_screen_inches),
    appleCarplay: r.apple_carplay ?? null,
    appleCarplayConnection: r.apple_carplay_connection ?? null,
    androidAuto: r.android_auto ?? null,
    androidAutoConnection: r.android_auto_connection ?? null,
    speakerCount: r.speaker_count ?? null,
    audioSystemBrand: r.audio_system_brand ?? null,
    upholsteryMaterial: r.upholstery_material ?? null,
    powerSeats: r.power_seats ?? null,
    powerSeatsScope: r.power_seats_scope ?? null,
    airConditioningType: r.air_conditioning_type ?? null,
    rearAcVents: r.rear_ac_vents ?? null,
  };
}

function num(v: unknown): number | null {
  return v === null || v === undefined ? null : Number(v);
}
