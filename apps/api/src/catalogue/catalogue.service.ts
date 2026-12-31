import { Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';
import { CatalogueFacets } from './catalogue.types';

/** One row of the union the query returns. */
interface FacetRow {
  kind: string;
  a: string | null;
  b: string | null;
  c: string | null;
  d: string | null;
}

/** The values the catalogue page's controls offer, read from the catalogue itself.
 *
 *  The joins are the list endpoint's own (`BASE_FROM` in vehicles.service), so a
 *  brand or a body style that no configuration carries never appears here: the
 *  answer is the set the catalogue can actually answer with.
 *
 *  A body style, a fuel and a transmission are offered once each, in lowercase:
 *  the list endpoint compares them case-insensitively (`lower(...) = ANY(...)`), so
 *  "Petrol" and "petrol" are one choice on the page and not two. Only case is
 *  folded. Nothing is trimmed, translated or merged, and two different spellings
 *  stay two values: "petrol" and "petrol (gasoline)" are still two options. */
@Injectable()
export class CatalogueService {
  constructor(private readonly db: Db) {}

  async facets(): Promise<CatalogueFacets> {
    const rows = await this.db.query<FacetRow>(`
      WITH catalogue AS (
        SELECT b.slug AS brand_slug, b.name AS brand_name,
               vm.slug AS model_slug, vm.name AS model_name,
               vm.body_style, vm.segment, e.fuel_type, tr.type AS trans_type, py.model_year,
               dt.name AS drive_name, vc.seats, vc.doors, ec.power_hp
        FROM vehicle_configurations vc
        JOIN trims t ON t.id = vc.trim_id
        JOIN production_years py ON py.id = t.production_year_id
        LEFT JOIN generations g ON g.id = py.generation_id
        JOIN vehicle_models vm ON vm.id = COALESCE(g.model_id, py.model_id)
        JOIN brands b ON b.id = vm.brand_id
        LEFT JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
        LEFT JOIN engines e ON e.id = ec.engine_id
        LEFT JOIN transmissions tr ON tr.id = vc.transmission_id
        LEFT JOIN drivetrains dt ON dt.id = vc.drivetrain_id
      )
      SELECT 'make' AS kind, brand_slug AS a, brand_name AS b, NULL::text AS c, NULL::text AS d
      FROM catalogue GROUP BY brand_slug, brand_name
      UNION ALL
      SELECT 'model', model_slug, model_name, brand_slug, brand_name
      FROM catalogue GROUP BY model_slug, model_name, brand_slug, brand_name
      UNION ALL
      SELECT 'year', model_year::text, NULL, NULL, NULL
      FROM catalogue WHERE model_year IS NOT NULL GROUP BY model_year
      UNION ALL
      SELECT 'body', lower(body_style), NULL, NULL, NULL
      FROM catalogue WHERE body_style IS NOT NULL GROUP BY lower(body_style)
      UNION ALL
      SELECT 'fuel', lower(fuel_type), NULL, NULL, NULL
      FROM catalogue WHERE fuel_type IS NOT NULL GROUP BY lower(fuel_type)
      UNION ALL
      SELECT 'transmission', lower(trans_type), NULL, NULL, NULL
      FROM catalogue WHERE trans_type IS NOT NULL GROUP BY lower(trans_type)
      UNION ALL
      SELECT 'drivetrain', lower(drive_name), NULL, NULL, NULL
      FROM catalogue WHERE drive_name IS NOT NULL GROUP BY lower(drive_name)
      UNION ALL
      SELECT 'seats', seats::text, NULL, NULL, NULL
      FROM catalogue WHERE seats IS NOT NULL GROUP BY seats
      UNION ALL
      SELECT 'doors', doors::text, NULL, NULL, NULL
      FROM catalogue WHERE doors IS NOT NULL GROUP BY doors
      UNION ALL
      -- The category tabs, by the same predicates the list endpoint's category
      -- filter uses (CATEGORY_SQL in vehicles.service), over this CTE's own
      -- columns: a tab is offered only when a row actually matches it, and
      -- "sporty" includes "sports" there, so it does here too.
      SELECT 'category', 'suv', NULL, NULL, NULL
      WHERE EXISTS (SELECT 1 FROM catalogue WHERE lower(body_style) LIKE '%suv%')
      UNION ALL
      SELECT 'category', 'sports', NULL, NULL, NULL
      WHERE EXISTS (SELECT 1 FROM catalogue WHERE lower(segment) = 'sports')
      UNION ALL
      SELECT 'category', 'luxury', NULL, NULL, NULL
      WHERE EXISTS (SELECT 1 FROM catalogue WHERE lower(segment) = 'luxury')
      UNION ALL
      SELECT 'category', 'electric', NULL, NULL, NULL
      WHERE EXISTS (SELECT 1 FROM catalogue WHERE lower(fuel_type) LIKE '%electric%')
      UNION ALL
      SELECT 'category', 'sporty', NULL, NULL, NULL
      WHERE EXISTS (SELECT 1 FROM catalogue WHERE lower(segment) LIKE '%sport%')
      UNION ALL
      SELECT 'category', 'hybrid', NULL, NULL, NULL
      WHERE EXISTS (SELECT 1 FROM catalogue WHERE lower(fuel_type) LIKE '%hybrid%')
      UNION ALL
      SELECT 'maxPower', max(power_hp)::text, NULL, NULL, NULL
      FROM catalogue WHERE power_hp IS NOT NULL
      ORDER BY 1, 2`);

    const answer: CatalogueFacets = {
      makes: [],
      models: [],
      years: [],
      bodies: [],
      fuels: [],
      transmissions: [],
      drivetrains: [],
      seats: [],
      doors: [],
      categories: [],
      maxPower: null,
    };
    for (const row of rows) {
      if (row.a === null) continue;
      switch (row.kind) {
        case 'make':
          answer.makes.push({ slug: row.a, name: row.b ?? row.a });
          break;
        case 'model':
          answer.models.push({
            slug: row.a,
            name: row.b ?? row.a,
            makeSlug: row.c ?? '',
            makeName: row.d ?? row.c ?? '',
          });
          break;
        case 'year':
          answer.years.push(Number(row.a));
          break;
        case 'body':
          answer.bodies.push(row.a);
          break;
        case 'fuel':
          answer.fuels.push(row.a);
          break;
        case 'transmission':
          answer.transmissions.push(row.a);
          break;
        case 'drivetrain':
          answer.drivetrains.push(row.a);
          break;
        case 'seats':
          answer.seats.push(Number(row.a));
          break;
        case 'doors':
          answer.doors.push(Number(row.a));
          break;
        case 'category':
          answer.categories.push(row.a);
          break;
        case 'maxPower': {
          const power = Number(row.a);
          if (Number.isFinite(power) && power > 0) answer.maxPower = power;
          break;
        }
        default:
          break;
      }
    }
    return answer;
  }
}
