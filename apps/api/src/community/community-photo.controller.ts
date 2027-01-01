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
import { requireSurfaceOpen, surfaceGuard } from '../config/surface-flags';
import { Db } from '../db/db.module';
import { DeletedPhoto, UploadedPhoto } from '../media/photo.types';
import { deleteOwnedPhoto, isPhotoAdmin } from '../media/photo-delete';
import { uploadedPhotoRef } from '../media/uploaded-photo';
import { STORAGE_DRIVER } from '../media/media-upload.service';
import { stripUploadedPhoto } from '../media/image-processing';
import { ModerationService } from '../moderation/moderation.service';
import type { StorageDriver } from '../media/storage';

const MAX = 10 * 1024 * 1024;

/** Extension from the file's own magic bytes, never from the declared type:
 *  a renamed executable must not become a served "photo". */
export function sniffImageExt(buffer: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
    return 'jpg';
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return 'png';
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'webp';
  return null;
}

/** Community post photo upload: the full photo the composer picked, stored
 *  through the StorageDriver and served back by key, so the post's image_url
 *  points at a real uploaded file instead of a preview that never leaves the
 *  device. Today's driver is temporary local disk, so by the reviewer's
 *  storage decision upload is branch-review only and hard-closed in
 *  production until free durable storage is proven with supervision,
 *  deletion and backup. Serve/delete below stay open for existing photos. */
@ApiTags('community')
@Controller('community/photos')
export class CommunityPhotoController {
  constructor(
    private readonly db: Db,
    @Inject(STORAGE_DRIVER) private readonly store: StorageDriver,
    // Default keeps direct construction in unit specs working; Nest
    // injects the shared instance from ModerationModule.
    private readonly moderation: ModerationService = new ModerationService(db),
  ) {}

  @Post('upload')
  @UseGuards(JwtAuthGuard, surfaceGuard('communityPhotoUpload'))
  @ApiCreatedResponse({ type: UploadedPhoto })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX } }))
  async upload(
    @Req() req: AuthedRequest,
    @UploadedFile() file?: { buffer: Buffer; mimetype: string; size: number },
  ) {
    /* Refuse before anything is written: temporary local disk must never be
       adopted as production storage by an environment variable. */
    requireSurfaceOpen('communityPhotoUpload');
    if (!file) throw new BadRequestException('photo file is required');
    if (file.size > MAX) throw new BadRequestException('photo is too large (10MB max)');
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
    const key = `community/${req.user.sub}/${randomUUID()}-${hash}.${ext}`;
    await this.store.put(key, cleaned);
    return { url: `/community/photos/${key}`, key };
  }

  @Get('community/:user/:name')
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
    @Param('user') user: string,
    @Param('name') name: string,
    @Res() res: Response,
  ) {
    if (!/^[\w-]+$/.test(user) || !/^[\w-]+\.(jpg|png|webp)$/.test(name)) {
      res.status(400).json({ code: 'BAD_KEY' });
      return;
    }
    const actor = req.user;
    const privileged = actor !== undefined && (actor.sub === user || isPhotoAdmin(actor));
    if (!privileged) {
      const candidates = await this.db.query<{ image_url: string; live: boolean }>(
        `SELECT image_url,
                (status = 'published' AND visibility = 'public') AS live
           FROM community_posts
          WHERE image_url LIKE $1`,
        [`%${name}%`],
      );
      const live = candidates.some((row) => {
        const ref = uploadedPhotoRef(row.image_url);
        return row.live && ref?.kind === 'community' && ref.owner === user && ref.name === name;
      });
      if (!live) {
        res.status(404).json({ code: 'NOT_FOUND' });
        return;
      }
    }
    try {
      const data = await this.store.get(`community/${user}/${name}`);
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

  /** حذف صورة منشور: the uploading user (or an admin/moderator) deletes the
   *  file from disk; posts that showed it keep their text with no photo
   *  instead of a broken image. Post status/moderation is untouched. */
  @Delete('community/:user/:name')
  @UseGuards(JwtAuthGuard)
  @ApiOkResponse({ type: DeletedPhoto })
  async remove(
    @Req() req: AuthedRequest,
    @Param('user') user: string,
    @Param('name') name: string,
  ) {
    return deleteOwnedPhoto(
      this.store,
      'community',
      user,
      name,
      req.user,
      async (_urls, isAdmin) => {
        const candidates = await this.db.query<{
          id: string;
          image_url: string;
          user_id: string;
        }>(
          `SELECT id, image_url, user_id::text AS user_id
           FROM community_posts WHERE image_url LIKE $1`,
          [`%${name}%`],
        );
        const matched = candidates.filter((row) => {
          const ref = uploadedPhotoRef(row.image_url);
          return (
            ref?.kind === 'community' &&
            ref.owner === user &&
            ref.name === name &&
            (isAdmin || row.user_id === user)
          );
        });
        if (!matched.length) return 0;
        const rows = await this.db.query(
          `UPDATE community_posts
            SET image_url = NULL, image_alt = NULL, updated_at = now()
          WHERE id = ANY($1::uuid[]) RETURNING id`,
          [matched.map((row) => row.id)],
        );
        return rows.length;
      },
    );
  }
}
