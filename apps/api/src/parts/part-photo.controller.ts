import {
  BadRequestException,
  Controller,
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
import { ApiTags } from '@nestjs/swagger';
import { createHash, randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { sniffImageExt } from '../community/community-photo.controller';
import { LocalDiskDriver } from '../media/storage';
const MAX = 8 * 1024 * 1024;

/** Dealer part-photo upload: directed photos (full/label/mounting/defect)
 *  stored on local disk (free), served back by key. */
@ApiTags('parts-marketplace')
@Controller('part-offers/photos')
export class PartPhotoController {
  private readonly store = new LocalDiskDriver(process.env.MEDIA_DIR ?? './.media');

  @Post('upload')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX } }))
  async upload(
    @Req() req: AuthedRequest,
    @UploadedFile() file?: { buffer: Buffer; mimetype: string; size: number },
  ) {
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
  async serve(@Param('dealer') dealer: string, @Param('name') name: string, @Res() res: Response) {
    if (!/^[\w-]+$/.test(dealer) || !/^[\w.-]+$/.test(name)) {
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
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(data);
    } catch {
      res.status(404).json({ code: 'NOT_FOUND' });
    }
  }
}
