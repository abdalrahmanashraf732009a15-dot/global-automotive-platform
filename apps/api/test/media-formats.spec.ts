import { INestApplication } from '@nestjs/common';
import { readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import request from 'supertest';
import sharp from 'sharp';
import type { Sharp } from 'sharp';
import { createApp, createUser, pool, v1 } from './helpers';

const PW = 'test-password-fake-000';
let ipCounter = 0;
const fwd = () => `10.13.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;
const MEDIA_DIR = '/tmp/gap-test-media';

/**
 * The upload endpoint promises "JPEG, PNG, WebP and AVIF, detected by content".
 * JPEG and PNG are covered elsewhere; these are the other two, plus the rule that a
 * small picture is never upscaled into the responsive widths.
 */
describe('media upload accepts the other two declared image formats', () => {
  let app: INestApplication;
  const p = pool();
  let adminTok: string;
  let vcfgId: string;

  const savedUploadEnv = process.env.VISION_ADMIN_MEDIA_UPLOAD;

  beforeAll(async () => {
    /* Admin media upload is storage-gated and closed by default; open it
       explicitly for this non-production suite (closed proven elsewhere). */
    process.env.VISION_ADMIN_MEDIA_UPLOAD = 'open';
    app = await createApp();
    await createUser(p, 'j8-media@example.test', PW, { role: 'admin' });
    adminTok = (
      await request(app.getHttpServer())
        .post(v1('/auth/login'))
        .set('X-Forwarded-For', fwd())
        .send({ email: 'j8-media@example.test', password: PW })
        .expect(200)
    ).body.access as string;
    const v = await p.query<{ id: string }>('SELECT id FROM vehicle_configurations LIMIT 1');
    vcfgId = v.rows[0].id;
  }, 120_000);

  afterAll(async () => {
    await p.end();
    await app.close();
    if (savedUploadEnv === undefined) delete process.env.VISION_ADMIN_MEDIA_UPLOAD;
    else process.env.VISION_ADMIN_MEDIA_UPLOAD = savedUploadEnv;
  });

  const square = () =>
    sharp({ create: { width: 32, height: 32, channels: 3, background: { r: 12, g: 34, b: 56 } } });

  function upload(image: Buffer, name: string) {
    return request(app.getHttpServer())
      .post(v1('/media'))
      .set('Authorization', `Bearer ${adminTok}`)
      .set('X-Forwarded-For', fwd())
      .attach('file', image, name)
      .attach(
        'evidence',
        Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n'),
        'e.pdf',
      )
      .field('vehicleConfigurationId', vcfgId)
      .field('viewType', 'exterior')
      .field('licenseType', 'CC-BY-4.0')
      .field('sourceUrl', 'https://example.test/j8-format')
      .field('sourceName', 'J8 format test')
      .field('commercialUseAllowed', 'true');
  }

  for (const [format, encode] of [
    ['webp', (s: Sharp) => s.webp().toBuffer()],
    ['avif', (s: Sharp) => s.avif().toBuffer()],
  ] as const) {
    it(`accepts a ${format} upload and stores it as one WebP with no upscaled sizes`, async () => {
      const res = await upload(await encode(square()), `tiny.${format}`).expect(201);
      expect(res.body.mediaAssetId).toMatch(/^[0-9a-f-]{36}$/);

      const row = await p.query<{ mime_type: string; width: number; height: number; key: string }>(
        `SELECT mime_type, width, height, storage_key AS key FROM media_assets WHERE id = $1`,
        [res.body.mediaAssetId],
      );
      expect(row.rows[0].mime_type).toBe('image/webp');
      expect(row.rows[0].width).toBe(32);
      expect(row.rows[0].height).toBe(32);

      // 32px is below every responsive width, so only the original is written.
      const files = await readdir(join(MEDIA_DIR, dirname(row.rows[0].key)));
      expect(files).toEqual(['original.webp']);
    });
  }

  it('stores the optional licence terms and the picture captions it was given', async () => {
    const res = await upload(await square().webp().toBuffer(), 'terms.webp')
      .field('angle', 'front-three-quarter')
      .field('colorName', 'Test blue')
      .field('altText', 'A synthetic 32px square')
      .field('modificationAllowed', 'true')
      .field('attributionRequired', 'true')
      .field('attributionText', 'Photo by J8 test')
      .field('redistributionAllowed', 'false')
      .expect(201);

    const lic = await request(app.getHttpServer())
      .get(v1(`/media/${res.body.mediaAssetId}/licence`))
      .set('Authorization', `Bearer ${adminTok}`)
      .set('X-Forwarded-For', fwd())
      .expect(200);
    expect(lic.body).toMatchObject({
      modification_allowed: true,
      attribution_required: true,
      attribution_text: 'Photo by J8 test',
      redistribution_allowed: false,
      verification_status: 'unverified',
    });

    const img = await p.query<{ angle: string; color_name: string; alt_text: string }>(
      `SELECT i.angle, i.color_name, m.alt_text FROM vehicle_images i
         JOIN media_assets m ON m.id = i.media_asset_id
        WHERE m.id = $1`,
      [res.body.mediaAssetId],
    );
    expect(img.rows[0]).toMatchObject({
      angle: 'front-three-quarter',
      color_name: 'Test blue',
      alt_text: 'A synthetic 32px square',
    });
  });
});
