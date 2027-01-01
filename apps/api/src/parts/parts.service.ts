import { Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import { ListPartsDto } from './list-parts.dto';
import { publicSourceName } from './source-allowlist';
import {
  PartBrandOption,
  PartCategoryOption,
  PartDetail,
  PartList,
  PartSummary,
} from './parts.types';

/**
 * The publication gate, in one place and in SQL.
 *
 * `products.status = 'published'` is the whole of it. It is written here rather
 * than in the controller so that the list, the detail, the brand options and the
 * category options cannot drift apart: every query in this file carries the same
 * predicate, which is what stops a filter value or a count from revealing a row
 * the list would not show.
 *
 * The source name is the one field that is not passed through as stored: it goes
 * through `publicSourceName`, which shows a name only when it is a source
 * registered for import, and never when the name says it is a fixture or a
 * preview.
 *
 * Verification is mostly not part of the gate. `products.verification_status`
 * is a different column with a different meaning, and a published row that has not
 * been verified is published: the API shows it and says, in its own field, that it
 * has not been verified. The exception is a reviewer decision: rejected or
 * deprecated rows leave the public catalogue instead of passing silently
 * with no warning badge.
 */
const PUBLISHED = `p.status = 'published' AND p.verification_status NOT IN ('rejected', 'deprecated')`;

const SUMMARY_COLUMNS = `
  p.id,
  p.sku,
  p.name,
  p.slug,
  p.verification_status,
  b.name AS brand_name,
  b.slug AS brand_slug,
  c.name AS category_name,
  c.code AS category_code,
  s.name AS source_name,
  EXISTS (
    SELECT 1 FROM product_images i
     WHERE i.product_id = p.id AND i.status = 'published'
  ) AS has_image`;

const FROM = `
  FROM products p
  JOIN product_brands b ON b.id = p.product_brand_id
  JOIN product_categories c ON c.id = p.category_id
  LEFT JOIN data_sources s ON s.id = p.source_id`;

interface Row {
  id: string;
  sku: string;
  name: string;
  slug: string;
  verification_status: string;
  brand_name: string;
  brand_slug: string;
  category_name: string;
  category_code: string;
  source_name: string | null;
  has_image: boolean;
  description?: string | null;
  total_count?: string;
}

const toSummary = (row: Row): PartSummary => ({
  id: row.id,
  sku: row.sku,
  name: row.name,
  slug: row.slug,
  brandName: row.brand_name,
  brandSlug: row.brand_slug,
  categoryName: row.category_name,
  categoryCode: row.category_code,
  verificationStatus: row.verification_status,
  sourceName: publicSourceName(row.source_name),
  hasImage: row.has_image,
});

@Injectable()
export class PartsService {
  constructor(private readonly db: Db) {}

  async list(q: ListPartsDto): Promise<PartList> {
    const take = q.take ?? 24;
    const skip = q.skip ?? 0;
    const where: string[] = [PUBLISHED];
    const params: unknown[] = [];
    if (q.brand) {
      params.push(q.brand);
      where.push(`b.slug = $${params.length}`);
    }
    if (q.category) {
      params.push(q.category);
      where.push(`c.code = $${params.length}`);
    }
    const clause = where.join(' AND ');
    const rows = await this.db.query<Row>(
      `SELECT ${SUMMARY_COLUMNS}, count(*) OVER () AS total_count
         ${FROM}
        WHERE ${clause}
        ORDER BY p.name ASC, p.sku ASC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, take, skip],
    );
    return {
      items: rows.map(toSummary),
      total: rows.length ? Number(rows[0]!.total_count) : 0,
      take,
      skip,
    };
  }

  /**
   * One part by slug. A draft, an in-review row and an archived row are answered
   * exactly like a slug that does not exist: the same 404, with no body and no
   * hint that something is there.
   */
  async one(slug: string): Promise<PartDetail> {
    const rows = await this.db.query<Row>(
      `SELECT ${SUMMARY_COLUMNS}, p.description
         ${FROM}
        WHERE ${PUBLISHED} AND p.slug = $1`,
      [slug],
    );
    const row = rows[0];
    if (!row) throw new NotFoundException('part not found');
    const summary = toSummary(row);
    /* The description names the catalogue it was read from ("Read from the NGK ...
       printed page 182"), so it is the source's attribution in prose, not a neutral
       note about the part. A row whose source may not be named may not carry that
       sentence either: the source line going quiet while the description still names
       the catalogue is the same disclosure with one gate in front of it. */
    return {
      ...summary,
      description: summary.sourceName ? (row.description ?? null) : null,
    };
  }

  /** The brands a filter may offer: only those a published part carries. */
  async brands(): Promise<PartBrandOption[]> {
    const rows = await this.db.query<{ slug: string; name: string; parts: string }>(
      `SELECT b.slug, b.name, count(*)::text AS parts
         ${FROM}
        WHERE ${PUBLISHED}
        GROUP BY b.slug, b.name
        ORDER BY b.name ASC`,
    );
    return rows.map((row) => ({ slug: row.slug, name: row.name, parts: Number(row.parts) }));
  }

  /** The categories a filter may offer, and their published counts. */
  async categories(): Promise<PartCategoryOption[]> {
    const rows = await this.db.query<{ code: string; name: string; parts: string }>(
      `SELECT c.code, c.name, count(*)::text AS parts
         ${FROM}
        WHERE ${PUBLISHED}
        GROUP BY c.code, c.name
        ORDER BY c.name ASC`,
    );
    return rows.map((row) => ({ code: row.code, name: row.name, parts: Number(row.parts) }));
  }
}
