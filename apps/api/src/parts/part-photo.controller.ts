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
import { sniffImageExt } from '../community/community-photo.controller';
import { Db } from '../db/db.module';
import { DeletedPhoto, UploadedPhoto } from '../media/photo.types';
import { deleteOwnedPhoto } from '../media/photo-delete';
import { requireSurfaceOpen, surfaceGuard } from '../config/surface-flags';
import { STORAGE_DRIVER } from '../media/media-upload.service';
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
    const hash = createHash('sha256').update(file.buffer).digest('hex').slice(0, 16);
    const key = `parts/${req.user.sub}/${randomUUID()}-${hash}.${ext}`;
    await this.store.put(key, file.buffer);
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
  async serve(@Param('dealer') dealer: string, @Param('name') name: string, @Res() res: Response) {
    if (!/^[\w-]+$/.test(dealer) || !/^[\w-]+\.(jpg|png|webp)$/.test(name)) {
      res.status(400).json({ code: 'BAD_KEY' });
      return;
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
    return deleteOwnedPhoto(this.store, 'parts', dealer, name, req.user, async (urls, isAdmin) => {
      /* A published offer must keep its mandatory photos: the owner cannot
         strip full/label/mounting (or a used part's defect photo) out from
         under a live listing. Moderation removal stays possible. */
      if (!isAdmin) {
        const live = await this.db.query(
          `SELECT ph.id FROM part_offer_photos ph
             JOIN part_offers o ON o.id = ph.offer_id
            WHERE ph.url = ANY($1::text[]) AND o.status = 'published'
              AND ph.kind IN ('full', 'label', 'mounting', 'defect')`,
          [urls],
        );
        if (live.length)
          throw new BadRequestException({
            code: 'PHOTO_REQUIRED_BY_PUBLISHED_OFFER',
            message: 'a mandatory photo of a published offer cannot be deleted',
          });
      }
      const rows = await this.db.query(
        `DELETE FROM part_offer_photos ph
           USING part_offers o JOIN sellers s ON s.id = o.seller_id
          WHERE ph.offer_id = o.id AND ph.url = ANY($1::text[])
            AND ($2::boolean OR s.user_id::text = $3)
          RETURNING ph.id`,
        [urls, isAdmin, dealer],
      );
      return rows.length;
    });
  }
}
