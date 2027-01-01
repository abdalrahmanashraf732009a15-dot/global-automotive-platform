import {
  BadRequestException,
  Controller,
  Inject,
  Delete,
  Get,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiCreatedResponse, ApiOkResponse, ApiResponse, ApiTags } from '@nestjs/swagger';
import { createHash, randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MaybeAuthedRequest, OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { sniffImageExt } from '../community/community-photo.controller';
import { Db } from '../db/db.module';
import { DeletedPhoto, UploadedPhoto } from '../media/photo.types';
import { deleteOwnedPhoto, isPhotoAdmin } from '../media/photo-delete';
import { uploadedPhotoRef } from '../media/uploaded-photo';
import { requireSurfaceOpen, surfaceGuard } from '../config/surface-flags';
import { completenessScore } from './parts-marketplace.domain';
import { STORAGE_DRIVER } from '../media/media-upload.service';
import { stripUploadedPhoto } from '../media/image-processing';
import { ModerationService } from '../moderation/moderation.service';
import type { StorageDriver } from '../media/storage';
const MAX = 8 * 1024 * 1024;

/** Dealer part-photo upload: directed photos (full/label/mounting/defect)
 *  stored on temporary local disk, branch-review only; served back by key. */
@ApiTags('parts-marketplace')
@Controller('part-offers/photos')
export class PartPhotoController {
  constructor(
    private readonly db: Db,
    @Inject(STORAGE_DRIVER) private readonly store: StorageDriver,
    // Default keeps direct construction in unit specs working; Nest
    // injects the shared instance from ModerationModule.
    private readonly moderation: ModerationService = new ModerationService(db),
  ) {}

  @Post('upload')
  @UseGuards(JwtAuthGuard, surfaceGuard('partPhotoUpload'))
  @ApiCreatedResponse({ type: UploadedPhoto })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX } }))
  async upload(
    @Req() req: AuthedRequest,
    @UploadedFile() file?: { buffer: Buffer; mimetype: string; size: number },
  ) {
    /* Reviewer storage decision: part-photo upload is branch-review only and
       hard-closed in production until free durable storage is proven with
       supervision, deletion and backup. Refuse before any storage write;
       external photo URLs remain allowed and are verified at offer approval.
       Reading/deleting existing photos stays open for supervision. */
    requireSurfaceOpen('partPhotoUpload');
    if (!file) throw new BadRequestException('photo file is required');
    if (file.size > MAX) throw new BadRequestException('photo is too large (8MB max)');
    // Extension from magic bytes, never the declared mimetype (same rule as
    // community photos): a renamed file must not become a served "photo".
    const ext = sniffImageExt(file.buffer);
    if (!ext) throw new BadRequestException('photo must be JPEG, PNG or WebP');
    /* A suspended/banned account does not consume upload storage. */
    await this.moderation.gate(req.user.sub, 'upload');
    /* Never store the raw phone file: EXIF GPS/device data is stripped
       and orientation applied before anything reaches storage. */
    let cleaned: Buffer;
    try {
      cleaned = await stripUploadedPhoto(file.buffer, ext);
    } catch {
      throw new BadRequestException('photo must be a readable JPEG, PNG or WebP');
    }
    const hash = createHash('sha256').update(cleaned).digest('hex').slice(0, 16);
    const key = `parts/${req.user.sub}/${randomUUID()}-${hash}.${ext}`;
    await this.store.put(key, cleaned);
    return { url: `/part-offers/photos/${key}`, key };
  }

  @Get('parts/:dealer/:name')
  @ApiResponse({
    status: 200,
    description: 'The stored photo itself (JPEG, PNG or WebP)',
    content: {
      'image/jpeg': { schema: { type: 'string', format: 'binary' } },
      'image/png': { schema: { type: 'string', format: 'binary' } },
      'image/webp': { schema: { type: 'string', format: 'binary' } },
    },
  })
  @UseGuards(OptionalJwtAuthGuard)
  async serve(
    @Req() req: MaybeAuthedRequest,
    @Param('dealer') dealer: string,
    @Param('name') name: string,
    @Res() res: Response,
  ) {
    if (!/^[\w-]+$/.test(dealer) || !/^[\w-]+\.(jpg|png|webp)$/.test(name)) {
      res.status(400).json({ code: 'BAD_KEY' });
      return;
    }
    /* A known URL is not a public capability after moderation: serve only
       while a live published offer references this exact file, or to its
       owner / an admin-moderator for preview and supervision. Candidate
       rows are matched by canonical ref so alternate spellings count. */
    const actor = req.user;
    const privileged = actor !== undefined && (actor.sub === dealer || isPhotoAdmin(actor));
    if (!privileged) {
      const candidates = await this.db.query<{ url: string; live: boolean }>(
        `SELECT ph.url,
                (o.status = 'published' AND o.expires_at > now()
                 AND s.status = 'approved'
                 AND NOT EXISTS (
                   SELECT 1 FROM user_penalties up
                    WHERE up.user_id = s.user_id
                      AND up.level IN ('suspend', 'ban')
                      AND up.revoked_at IS NULL
                      AND up.starts_at <= now()
                      AND (up.expires_at IS NULL OR up.expires_at > now()))) AS live
           FROM part_offer_photos ph
           JOIN part_offers o ON o.id = ph.offer_id
           JOIN sellers s ON s.id = o.seller_id
          WHERE ph.url LIKE $1`,
        [`%${name}%`],
      );
      const live = candidates.some((row) => {
        const ref = uploadedPhotoRef(row.url);
        return row.live && ref?.kind === 'parts' && ref.owner === dealer && ref.name === name;
      });
      if (!live) {
        res.status(404).json({ code: 'NOT_FOUND' });
        return;
      }
    }
    try {
      const data = await this.store.get(`parts/${dealer}/${name}`);
      const ext = name.split('.').pop();
      res.setHeader(
        'Content-Type',
        ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg',
      );
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.send(data);
    } catch {
      res.status(404).json({ code: 'NOT_FOUND' });
    }
  }

  /** حذف صورة قطعة: the uploading dealer (or an admin/moderator) deletes the
   *  file from disk and its offer-photo rows go with it, so no offer keeps
   *  pointing at a photo that is gone. */
  @Delete('parts/:dealer/:name')
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({ type: DeletedPhoto })
  async remove(
    @Req() req: AuthedRequest,
    @Param('dealer') dealer: string,
    @Param('name') name: string,
  ) {
    return deleteOwnedPhoto(this.store, 'parts', dealer, name, req.user, async (_urls, isAdmin) => {
      const client = await this.db.pool.connect();
      try {
        await client.query('BEGIN');
        const candidateRows = (
          await client.query<{
            id: string;
            offer_id: string;
            url: string;
            kind: string;
            status: string;
            seller_user_id: string;
          }>(
            `SELECT ph.id, ph.offer_id, ph.url, ph.kind, o.status, s.user_id::text AS seller_user_id
               FROM part_offer_photos ph
               JOIN part_offers o ON o.id = ph.offer_id
               JOIN sellers s ON s.id = o.seller_id
              WHERE ph.url LIKE $1`,
            [`%${name}%`],
          )
        ).rows;
        const matches = (rows: typeof candidateRows) =>
          rows.filter((row) => {
            const ref = uploadedPhotoRef(row.url);
            return (
              ref?.kind === 'parts' &&
              ref.owner === dealer &&
              ref.name === name &&
              (isAdmin || row.seller_user_id === dealer)
            );
          });
        const offerIds = [...new Set(matches(candidateRows).map((row) => row.offer_id))].sort();
        if (offerIds.length) {
          /* Lock offers in one order before re-reading status/photos. Offer
             approval locks its offer first too, so approval and mandatory
             photo deletion cannot both pass on the same stale state. */
          await client.query(
            'SELECT id FROM part_offers WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
            [offerIds],
          );
        }
        const matched = matches(
          (
            await client.query<{
              id: string;
              offer_id: string;
              url: string;
              kind: string;
              status: string;
              seller_user_id: string;
            }>(
              `SELECT ph.id, ph.offer_id, ph.url, ph.kind, o.status, s.user_id::text AS seller_user_id
                 FROM part_offer_photos ph
                 JOIN part_offers o ON o.id = ph.offer_id
                 JOIN sellers s ON s.id = o.seller_id
                WHERE ph.offer_id = ANY($1::uuid[]) AND ph.url LIKE $2
                FOR UPDATE OF ph`,
              [offerIds, `%${name}%`],
            )
          ).rows,
        );
        if (
          !isAdmin &&
          matched.some(
            (row) =>
              row.status === 'published' &&
              ['full', 'label', 'mounting', 'defect'].includes(row.kind),
          )
        )
          throw new BadRequestException({
            code: 'PHOTO_REQUIRED_BY_PUBLISHED_OFFER',
            message: 'a mandatory photo of a published offer cannot be deleted',
          });
        if (!matched.length) {
          await client.query('COMMIT');
          return 0;
        }
        const mandatoryPublished = matched.filter(
          (row) =>
            row.status === 'published' &&
            ['full', 'label', 'mounting', 'defect'].includes(row.kind),
        );
        if (mandatoryPublished.length) {
          await client.query(
            `UPDATE part_offers SET status = 'suspended', updated_at = now()
              WHERE id = ANY($1::uuid[]) AND status = 'published'`,
            [[...new Set(mandatoryPublished.map((row) => row.offer_id))]],
          );
        }
        const rows = (
          await client.query(
            'DELETE FROM part_offer_photos WHERE id = ANY($1::uuid[]) RETURNING id',
            [matched.map((row) => row.id)],
          )
        ).rows;
        /* Completeness feeds buyer ranking and was scored with the deleted
           photos counted: recompute it in the same transaction from the
           photos that remain, or an offer keeps points for gone files. */
        for (const offerId of [...new Set(matched.map((row) => row.offer_id))]) {
          const state = (
            await client.query(
              `SELECT d.part_type_code, d.market_name, d.manufacturer, d.part_model,
                      d.manufacturer_number, d.oem_number, d.alternate_numbers,
                      d.country_of_origin, d.manufacture_year, d.guided_fields,
                      d.created_by_seller_id, o.seller_id,
                      EXISTS (SELECT 1 FROM part_offers co
                               JOIN sellers cs ON cs.id = co.seller_id
                              WHERE co.definition_id = d.id
                                AND cs.id = d.created_by_seller_id
                                AND cs.status = 'approved'
                                AND co.status = 'published' AND co.expires_at > now()
                                AND NOT EXISTS (SELECT 1 FROM user_penalties up
                                                 WHERE up.user_id = cs.user_id
                                                   AND up.level IN ('suspend', 'ban')
                                                   AND up.revoked_at IS NULL
                                                   AND up.starts_at <= now()
                                                   AND (up.expires_at IS NULL
                                                        OR up.expires_at > now())))
                        AS creator_qualified,
                      o.price_amount, o.city, o.warranty, o.contact_phone,
                      COALESCE((SELECT json_agg(json_build_object('kind', ph.kind, 'url', ph.url))
                                  FROM part_offer_photos ph WHERE ph.offer_id = o.id),
                               '[]'::json) AS photos
                 FROM part_offers o JOIN part_definitions d ON d.id = o.definition_id
                WHERE o.id = $1`,
              [offerId],
            )
          ).rows[0] as Record<string, unknown> | undefined;
          if (!state) continue;
          const score = completenessScore({
            partTypeCode: String(state.part_type_code ?? ''),
            marketName: String(state.market_name ?? ''),
            manufacturer: String(state.manufacturer ?? ''),
            partModel: (state.part_model as string | null) ?? null,
            manufacturerNumber: (state.manufacturer_number as string | null) ?? null,
            oemNumber: (state.oem_number as string | null) ?? null,
            alternateNumbers: (state.alternate_numbers as string[] | null) ?? [],
            countryOfOrigin: (state.country_of_origin as string | null) ?? null,
            manufactureYear: (state.manufacture_year as number | null) ?? null,
            /* Guided fields earn completeness only when their creator is
               qualified or is this seller, exactly as at creation: hidden
               unqualified fields must not gain ranking points here. */
            guidedFields:
              state.creator_qualified || state.created_by_seller_id === state.seller_id
                ? ((state.guided_fields as Record<string, string> | null) ?? {})
                : {},
            priceAmount: state.price_amount === null ? null : Number(state.price_amount),
            city: (state.city as string | null) ?? null,
            warranty: (state.warranty as string | null) ?? null,
            contactPhone: (state.contact_phone as string | null) ?? null,
            photos:
              (state.photos as
                | { kind: 'full' | 'label' | 'mounting' | 'defect' | 'other'; url: string }[]
                | null) ?? [],
          });
          await client.query(
            'UPDATE part_offers SET completeness = $2, updated_at = now() WHERE id = $1',
            [offerId, score],
          );
        }
        await client.query('COMMIT');
        return rows.length;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    });
  }
}
