import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PoolClient } from 'pg';
import { APP_CONFIG, AppConfig } from '../config/env';
import { Db } from '../db/db.module';
import { processImage, sniffImageFormat } from './image-processing';
import { StorageDriver, sha256Hex } from './storage';

/** Licence types accepted at upload: the only licences whose terms this platform can honour.
 *
 *  Order 018 (2026-12-14) refuses CC-BY-SA everywhere. Any change to a CC-BY-SA work - a crop,
 *  a resize, the WebP re-encode below, a LOD reduction - is a derivative, and ShareAlike forces
 *  the same licence onto that derivative, which a commercial platform cannot accept. The
 *  non-commercial and no-derivative classes are refused for the same reason. This list is one of
 *  the four places the policy is enforced: `tools/licenses/check-licenses.mjs` (asset files),
 *  `license_is_approved()` with `ck_license_type_refused` (migration 0018), and
 *  `scripts/validate-licenses.ts` (every row in the database).
 *
 *  The list is the media scope of `tools/licenses/license-policy-2d.json`, and
 *  `media-upload.service.spec.ts` fails if the two ever drift apart. Order 068 §4 split the
 *  policy in two: `MODELS_3D_LICENSE_TYPES` below is the 3D half
 *  (`tools/licenses/license-policy-3d.json`), which allows CC-BY-SA because the studio
 *  publishes the credit and the licence beside the model. `isAllowedLicenseType` takes the
 *  scope, so a 2D upload cannot be judged by the 3D list by accident. Widening either list is
 *  the owner's call, and a wider list has to pass that half's refusal classes first. */
export const ALLOWED_LICENSE_TYPES = [
  'CC0-1.0',
  'CC-BY-4.0',
  'Pexels',
  'Unsplash',
  'PROJECT-GENERATED',
  'OWNER-GENERATED',
  'PUBLIC-DOMAIN',
] as const;

/** The 3D half of the policy (order 068 §4): CC-BY-SA is allowed here, NC and ND are not. */
export const MODELS_3D_LICENSE_TYPES = [
  'CC0-1.0',
  'CC-BY-4.0',
  'CC-BY-SA-4.0',
  'CC-BY-SA-3.0',
  'CC-BY-SA-2.0',
  'PROJECT-GENERATED',
  'OWNER-GENERATED',
  'PUBLIC-DOMAIN',
] as const;

/**
 * The allow-list test, normalized the way migration 0018 normalizes the column:
 * 'project_generated' and 'PROJECT-GENERATED' are one type, and so are 'CC-BY-4.0' and
 * 'CC BY 4.0'. The database stores the spelling it is given; the comparison does not care.
 *
 * `scope` is the licence row's own scope ('2d' | '3d'), which migration 0042 added: a 2D row
 * is judged by the 2D list and a 3D row by the 3D one, the same split the SQL function makes.
 */
export function isAllowedLicenseType(licenseType: string, scope: '2d' | '3d' = '2d'): boolean {
  const key = normalizeLicenseType(licenseType);
  const list = scope === '3d' ? MODELS_3D_LICENSE_TYPES : ALLOWED_LICENSE_TYPES;
  return list.some((allowed) => normalizeLicenseType(allowed) === key);
}

function normalizeLicenseType(value: string): string {
  return String(value ?? '')
    .trim()
    .replace(/_/g, '-')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase();
}

export interface UploadInput {
  image: Buffer;
  evidence: Buffer;
  vehicleConfigurationId: string;
  viewType: 'exterior' | 'interior' | 'detail';
  angle?: string;
  colorName?: string;
  altText?: string;
  license: {
    licenseType: string;
    sourceUrl: string;
    sourceName: string;
    commercialUseAllowed: boolean;
    modificationAllowed?: boolean;
    attributionRequired?: boolean;
    attributionText?: string;
    redistributionAllowed?: boolean;
  };
  actorUserId: string;
  actorIp?: string;
}

export const STORAGE_DRIVER = Symbol('STORAGE_DRIVER');

function ipHash(ip: string | undefined): string | null {
  if (!ip) return null;
  return sha256Hex(Buffer.from(ip)).slice(0, 32);
}

@Injectable()
export class MediaUploadService {
  constructor(
    private readonly db: Db,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
  ) {}

  async upload(input: UploadInput): Promise<{ mediaAssetId: string; licenseId: string }> {
    if (input.image.length > this.cfg.mediaMaxBytes)
      throw new PayloadTooLargeException({
        code: 'FILE_TOO_LARGE',
        message: `Image exceeds ${this.cfg.mediaMaxBytes} bytes`,
      });
    const format = sniffImageFormat(input.image);
    if (!format)
      throw new UnsupportedMediaTypeException({
        code: 'UNSUPPORTED_IMAGE_TYPE',
        message: 'Only JPEG, PNG, WebP and AVIF images are accepted (detected by content)',
      });
    const evidenceKind = sniffEvidence(input.evidence);
    if (!evidenceKind)
      throw new UnsupportedMediaTypeException({
        code: 'UNSUPPORTED_EVIDENCE_TYPE',
        message: 'Licence evidence must be a PDF or an image',
      });
    if (!isAllowedLicenseType(input.license.licenseType))
      throw new BadRequestException({
        code: 'UNKNOWN_LICENSE_TYPE',
        message: `license_type must be one of ${ALLOWED_LICENSE_TYPES.join(', ')}`,
      });

    let processed;
    try {
      processed = await processImage(input.image);
    } catch {
      throw new BadRequestException({
        code: 'UNREADABLE_IMAGE',
        message: 'Image could not be decoded or exceeds the pixel limit',
      });
    }

    const imageSha = sha256Hex(input.image);
    const evidenceSha = sha256Hex(input.evidence);
    // Storage keys carry a random suffix: identical bytes uploaded twice get distinct rows and
    // distinct keys (media_assets.storage_key is UNIQUE). The content hash stays in the path
    // prefix for traceability and in checksum_sha256 for provenance.
    const imageKey = `media/${imageSha.slice(0, 8)}-${randomUUID()}`;
    const evidenceKey = `evidence/${evidenceSha.slice(0, 8)}-${randomUUID()}${evidenceKind === 'pdf' ? '.pdf' : '.webp'}`;
    const client = await this.db.pool.connect();
    const writtenKeys: string[] = [];
    const put = async (key: string, data: Buffer) => {
      await this.storage.put(key, data);
      writtenKeys.push(key);
    };
    try {
      await client.query('BEGIN');
      const cfgRow = await client.query<{ trim_id: string; production_year_id: string }>(
        `SELECT vc.trim_id, t.production_year_id
         FROM vehicle_configurations vc JOIN trims t ON t.id = vc.trim_id WHERE vc.id = $1`,
        [input.vehicleConfigurationId],
      );
      const cfg0 = cfgRow.rows[0];
      if (!cfg0)
        throw new NotFoundException({ code: 'VEHICLE_NOT_FOUND', message: 'Vehicle not found' });

      const evidenceId = await this.insertAsset(client, {
        storageKey: evidenceKey,
        mimeType: evidenceKind === 'pdf' ? 'application/pdf' : 'image/webp',
        byteSize: input.evidence.length,
        checksum: evidenceSha,
        uploadedBy: input.actorUserId,
      });

      const lic = await client.query<{ id: string }>(
        `INSERT INTO asset_licenses
           (license_type, source_url, source_name, commercial_use_allowed, modification_allowed,
            attribution_required, attribution_text, redistribution_allowed, verification_status,
            evidence_media_asset_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'unverified',$9) RETURNING id`,
        [
          input.license.licenseType,
          input.license.sourceUrl,
          input.license.sourceName,
          input.license.commercialUseAllowed,
          input.license.modificationAllowed ?? null,
          input.license.attributionRequired ?? null,
          input.license.attributionText ?? null,
          input.license.redistributionAllowed ?? null,
          evidenceId,
        ],
      );
      const licenseId = lic.rows[0].id;

      const mediaId = await this.insertAsset(client, {
        storageKey: `${imageKey}/original.webp`,
        mimeType: 'image/webp',
        byteSize: processed.webp.length,
        width: processed.width,
        height: processed.height,
        checksum: imageSha, // SHA-256 of the ORIGINAL upload, kept for provenance
        altText: input.altText,
        uploadedBy: input.actorUserId,
        licenseId,
      });

      await client.query(
        `INSERT INTO vehicle_images
           (production_year_id, trim_id, media_asset_id, view_type, angle, color_name, license_id, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'draft')`,
        [
          cfg0.production_year_id,
          cfg0.trim_id,
          mediaId,
          input.viewType,
          input.angle ?? null,
          input.colorName ?? null,
          licenseId,
        ],
      );

      await this.audit(client, input.actorUserId, 'media.upload', 'media_asset', mediaId, {
        license_id: licenseId,
        evidence_media_asset_id: evidenceId,
        sha256: imageSha,
        evidence_sha256: evidenceSha,
        ip_sha256: ipHash(input.actorIp),
      });
      /* Files first, commit last: a storage failure rolls the DB back, and
         any later failure deletes the files written so far. The reverse
         order could commit rows pointing at files that never landed. */
      await put(`${imageKey}/original.webp`, processed.webp);
      for (const s of processed.sizes) await put(`${imageKey}/w${s.width}.webp`, s.data);
      await put(evidenceKey, input.evidence);
      await client.query('COMMIT');
      return { mediaAssetId: mediaId, licenseId };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      await Promise.all(writtenKeys.map((key) => this.storage.delete(key).catch(() => {})));
      throw err;
    } finally {
      client.release();
    }
  }

  async licenceOf(mediaAssetId: string, actorUserId: string, actorIp?: string) {
    const rows = await this.db.query<{ license_id: string | null }>(
      'SELECT license_id FROM media_assets WHERE id = $1',
      [mediaAssetId],
    );
    const licId = rows[0]?.license_id;
    if (!licId)
      throw new NotFoundException({ code: 'MEDIA_NOT_FOUND', message: 'Media not found' });
    const lic = await this.db.query(
      `SELECT id, license_type, source_url, source_name, commercial_use_allowed,
              modification_allowed, attribution_required, attribution_text,
              redistribution_allowed, verification_status, verified_by, verified_at,
              evidence_media_asset_id, created_at
       FROM asset_licenses WHERE id = $1`,
      [licId],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, changes)
       VALUES ($1,'media.licence.read','asset_licenses',$2,$3)`,
      [actorUserId, licId, JSON.stringify({ ip_sha256: ipHash(actorIp) })],
    );
    return lic[0];
  }

  async revokeLicence(mediaAssetId: string, actorUserId: string, actorIp?: string) {
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<{ license_id: string | null }>(
        'SELECT license_id FROM media_assets WHERE id = $1 FOR UPDATE',
        [mediaAssetId],
      );
      const licId = found.rows[0]?.license_id;
      if (!licId)
        throw new NotFoundException({ code: 'MEDIA_NOT_FOUND', message: 'Media not found' });
      // Unpublish first: the revocation guard blocks un-verifying a licence that
      // published content still uses. Then deprecate the licence. The API's
      // effective content level drops immediately because it is computed live.
      await client.query(
        `UPDATE vehicle_images SET status = 'draft', display_status = 'withheld',
              display_status_reason = 'licence revoked', display_status_updated_at = now(),
              display_status_updated_by = $2, updated_at = now() WHERE license_id = $1`,
        [licId, actorUserId],
      );
      /* display_status too: the web image gates read it (with the
         licence family), not status, so a displayed registry record
         kept being served after its licence was revoked. */
      await client.query(
        `UPDATE media_assets SET status = 'draft', display_status = 'not_displayed', updated_at = now() WHERE license_id = $1`,
        [licId],
      );
      /* Same for the other published tables the revocation guard counts
         (3D assets/models, product images): revoking a licence a live
         3D model uses otherwise failed whole and changed nothing. */
      for (const table of ['assets_3d', 'vehicle_3d_models', 'product_images']) {
        await client.query(
          `UPDATE ${table} SET status = 'draft', updated_at = now() WHERE license_id = $1`,
          [licId],
        );
      }
      await client.query(
        `UPDATE asset_licenses SET verification_status = 'deprecated', updated_at = now() WHERE id = $1`,
        [licId],
      );
      await this.audit(client, actorUserId, 'media.licence.revoke', 'asset_licenses', licId, {
        media_asset_id: mediaAssetId,
        ip_sha256: ipHash(actorIp),
      });
      await client.query('COMMIT');
      return { licenseId: licId, revoked: true };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  private async insertAsset(
    client: PoolClient,
    a: {
      storageKey: string;
      mimeType: string;
      byteSize: number;
      width?: number;
      height?: number;
      checksum: string;
      altText?: string;
      uploadedBy: string;
      licenseId?: string;
    },
  ): Promise<string> {
    const r = await client.query<{ id: string }>(
      `INSERT INTO media_assets
         (storage_key, mime_type, byte_size, width, height, checksum_sha256, alt_text, uploaded_by, license_id, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'draft') RETURNING id`,
      [
        a.storageKey,
        a.mimeType,
        a.byteSize,
        a.width ?? null,
        a.height ?? null,
        a.checksum,
        a.altText ?? null,
        a.uploadedBy,
        a.licenseId ?? null,
      ],
    );
    return r.rows[0].id;
  }

  private async audit(
    client: PoolClient,
    actor: string,
    action: string,
    entityType: string,
    entityId: string,
    changes: Record<string, unknown>,
  ): Promise<void> {
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, changes)
       VALUES ($1,$2,$3,$4,$5)`,
      [actor, action, entityType, entityId, JSON.stringify(changes)],
    );
  }
}

/** Evidence must be a PDF (%PDF-) or a sniffed image. */
function sniffEvidence(buf: Buffer): 'pdf' | 'image' | null {
  if (buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-') return 'pdf';
  return sniffImageFormat(buf) ? 'image' : null;
}
