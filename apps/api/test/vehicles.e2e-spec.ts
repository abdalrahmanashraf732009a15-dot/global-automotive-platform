import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, pool } from './helpers';

/**
 * Phase 5 — the API half of the DOM proof.
 *
 * The DOM run (`scripts/verify-image-display.ts`) shows that no project-generated
 * picture is displayed on the catalogue routes. This file shows why: `GET
 * /vehicles` and `GET /vehicles/:id` never return a picture URL under `/cars/`,
 * the directory this project's own renders live in, even when the database holds
 * a published, primary, licence-approved row that points there.
 *
 * The withholding test is the one that carries the proof. Without it the suite
 * would only show that the seeded cars happen to have no picture, which would
 * pass just as well if the policy were missing. So the test writes the exact row
 * the importer writes for a generated picture — media asset, approved
 * `project_generated` licence, published primary `vehicle_images` row — asserts
 * the API still answers `imageKey: null`, and removes the rows afterwards.
 *
 * A second fixture does the opposite: a licensed photograph under
 * `/images/vehicles/` must still be served, so the test cannot pass by the API
 * simply dropping every picture.
 */
describe('vehicles: no project-generated picture URL leaves the API', () => {
  let app: INestApplication;
  let db: Pool;
  const created: { mediaAssets: string[]; licences: string[]; images: string[]; user?: string } = {
    mediaAssets: [],
    licences: [],
    images: [],
  };

  beforeAll(async () => {
    app = await createApp();
    db = pool();
  });

  afterAll(async () => {
    if (created.images.length > 0) {
      await db.query('DELETE FROM vehicle_images WHERE id = ANY($1::uuid[])', [created.images]);
    }
    /* A published asset may not lose its licence, so it is put back to draft
       first; the licence then goes, and the asset after it. */
    if (created.mediaAssets.length > 0) {
      await db.query(`UPDATE media_assets SET status = 'draft' WHERE id = ANY($1::uuid[])`, [
        created.mediaAssets,
      ]);
      await db.query('UPDATE media_assets SET license_id = NULL WHERE id = ANY($1::uuid[])', [
        created.mediaAssets,
      ]);
    }
    if (created.licences.length > 0) {
      await db.query('DELETE FROM asset_licenses WHERE id = ANY($1::uuid[])', [created.licences]);
    }
    if (created.mediaAssets.length > 0) {
      await db.query('DELETE FROM media_assets WHERE id = ANY($1::uuid[])', [created.mediaAssets]);
    }
    if (created.user) {
      await db.query('DELETE FROM users WHERE id = $1', [created.user]);
    }
    await db.end();
    await app.close();
  });

  const get = (path: string) => request(app.getHttpServer()).get(path);

  /** Every string in the payload, so a URL cannot hide in a nested field. */
  const stringsIn = (value: unknown, found: string[] = []): string[] => {
    if (typeof value === 'string') found.push(value);
    else if (Array.isArray(value)) value.forEach((v) => stringsIn(v, found));
    else if (value && typeof value === 'object') {
      Object.values(value as Record<string, unknown>).forEach((v) => stringsIn(v, found));
    }
    return found;
  };
  const carsUrls = (body: unknown): string[] =>
    stringsIn(body).filter((s) => s.startsWith('/cars/') || s.includes('/cars/'));

  const allVehicles = async (): Promise<{ id: string; imageKey?: string | null }[]> => {
    const items: { id: string; imageKey?: string | null }[] = [];
    for (let skip = 0; skip < 1000; skip += 100) {
      const res = await get(`/vehicles?take=100&skip=${skip}`).expect(200);
      items.push(...res.body.items);
      if (items.length >= res.body.total || res.body.items.length === 0) break;
    }
    return items;
  };

  /** A verifier row, because license_is_approved() requires verified_by. */
  const verifierId = async (): Promise<string> => {
    const email = 'phase5-e2e@vision.invalid';
    await db.query(
      `INSERT INTO users (email, status) VALUES ($1, 'active') ON CONFLICT (email) DO NOTHING`,
      [email],
    );
    const res = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    created.user = res.rows[0].id as string;
    return created.user;
  };

  /** Writes the picture rows the importer writes, for one seeded configuration. */
  const attachPicture = async (
    configurationId: string,
    storageKey: string,
    licenseType: 'project_generated' | 'licensed_photo',
  ): Promise<void> => {
    const verifier = await verifierId();
    const owner = await db.query(
      `SELECT py.id AS production_year_id, t.id AS trim_id
         FROM vehicle_configurations vc
         JOIN trims t ON t.id = vc.trim_id
         JOIN production_years py ON py.id = t.production_year_id
        WHERE vc.id = $1`,
      [configurationId],
    );
    const { production_year_id: productionYearId, trim_id: trimId } = owner.rows[0] as {
      production_year_id: string;
      trim_id: string;
    };
    /* A media row cannot be published before its licence is approved, and the
       licence points back at the asset as its evidence — the same order the
       importer uses. */
    const asset = await db.query(
      `INSERT INTO media_assets (storage_key, mime_type, byte_size, checksum_sha256, status)
       VALUES ($1, 'image/jpeg', 1024, repeat('a', 64), 'draft') RETURNING id`,
      [storageKey],
    );
    const mediaId = asset.rows[0].id as string;
    created.mediaAssets.push(mediaId);
    const licence = await db.query(
      `INSERT INTO asset_licenses
         (license_type, source_url, source_name, commercial_use_allowed, modification_allowed,
          attribution_required, verification_status, verified_by, verified_at, evidence_media_asset_id)
       VALUES ($1, 'https://example.invalid/phase5', $2, true, true, false,
               'verified', $3, now(), $4) RETURNING id`,
      [licenseType, `phase5-test:${licenseType}`, verifier, mediaId],
    );
    const licenceId = licence.rows[0].id as string;
    created.licences.push(licenceId);
    await db.query(
      `UPDATE media_assets SET license_id = $2, status = 'published', updated_at = now()
        WHERE id = $1`,
      [mediaId, licenceId],
    );
    const image = await db.query(
      `INSERT INTO vehicle_images
         (production_year_id, trim_id, media_asset_id, view_type, is_primary, license_id, status)
       VALUES ($1, $2, $3, 'exterior', true, $4, 'published') RETURNING id`,
      [productionYearId, trimId, mediaId, licenceId],
    );
    created.images.push(image.rows[0].id as string);
  };

  it('serves no /cars/ URL on the list, and none inside any field', async () => {
    const items = await allVehicles();
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(String(item.imageKey ?? '')).not.toContain('/cars/');
    }
    const res = await get('/vehicles?take=100').expect(200);
    expect(carsUrls(res.body)).toEqual([]);
  });

  it('serves no /cars/ URL on a car detail page', async () => {
    const items = await allVehicles();
    for (const item of items.slice(0, 10)) {
      const res = await get(`/vehicles/${item.id}`).expect(200);
      expect(carsUrls(res.body)).toEqual([]);
    }
  });

  it('withholds a published project-generated picture even as the primary image', async () => {
    const [target] = await allVehicles();
    const key = '/cars/car-phase5-withheld-test.jpg';
    await attachPicture(target.id, key, 'project_generated');

    /* The row is really there, published and primary: the null below is the
       policy answering, not an empty table. */
    const stored = await db.query(
      `SELECT count(*)::int AS n FROM vehicle_images i
         JOIN media_assets m ON m.id = i.media_asset_id
        WHERE i.production_year_id = (
                SELECT py.id FROM vehicle_configurations vc
                  JOIN trims t ON t.id = vc.trim_id
                  JOIN production_years py ON py.id = t.production_year_id
                 WHERE vc.id = $1)
          AND m.storage_key = $2 AND i.status = 'published' AND i.is_primary`,
      [target.id, key],
    );
    expect(stored.rows[0].n).toBe(1);

    const list = await get('/vehicles?take=100').expect(200);
    const row = list.body.items.find((v: { id: string }) => v.id === target.id);
    expect(row).toBeDefined();
    expect(row.imageKey ?? null).toBeNull();

    const detail = await get(`/vehicles/${target.id}`).expect(200);
    expect(detail.body.imageKey ?? null).toBeNull();
    expect(carsUrls(detail.body)).toEqual([]);
  });

  it('still serves a licensed photograph, so the check cannot pass by dropping every picture', async () => {
    const items = await allVehicles();
    const target = items[items.length - 1];
    const key = '/images/vehicles/phase5-licensed-test.jpg';
    await attachPicture(target.id, key, 'licensed_photo');

    const list = await get('/vehicles?take=100').expect(200);
    const row = list.body.items.find((v: { id: string }) => v.id === target.id);
    expect(row).toBeDefined();
    expect(row.imageKey).toBe(key);
    expect(row.imageKey).not.toMatch(/\/cars\//);
  });
});
