import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { LicenceRecord, MediaUploadResponse, RevokeLicenceResponse } from './media.dto';
import { IsBoolean, IsIn, IsOptional, IsString, IsUrl, IsUUID, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { JwtAuthGuard, AuthedRequest } from '../auth/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { MediaUploadService } from './media-upload.service';
import { UploadTooLargeInterceptor } from './upload-too-large.interceptor';

/** Minimal shape of a multer memory-storage file (avoids the global Express.Multer namespace). */
interface UploadedFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

class UploadMediaDto {
  @IsString() @IsUUID() vehicleConfigurationId!: string;
  @IsIn(['exterior', 'interior', 'detail']) viewType!: 'exterior' | 'interior' | 'detail';
  @IsOptional() @IsString() @MaxLength(30) angle?: string;
  @IsOptional() @IsString() @MaxLength(60) colorName?: string;
  @IsOptional() @IsString() @MaxLength(300) altText?: string;

  @IsString() @MaxLength(60) licenseType!: string;
  @IsUrl({ require_tld: false }) @MaxLength(500) sourceUrl!: string;
  @IsString() @MaxLength(200) sourceName!: string;
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  commercialUseAllowed!: boolean;
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  modificationAllowed?: boolean;
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  attributionRequired?: boolean;
  @IsOptional() @IsString() attributionText?: string;
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  redistributionAllowed?: boolean;
}

@ApiTags('media')
@ApiBearerAuth()
@Controller('media')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'moderator')
export class MediaController {
  constructor(private readonly uploads: MediaUploadService) {}

  @ApiCreatedResponse({ type: MediaUploadResponse })
  @ApiErrors(400, 401, 403, 404, 413)
  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({ description: 'image + evidence files plus licence fields' })
  @UseInterceptors(
    UploadTooLargeInterceptor,
    // The byte cap is not set here. MediaModule registers the multipart parser with
    // limits.fileSize = MEDIA_MAX_BYTES (config/env.ts), so the parser refuses an oversized part
    // while it is being read, in the server, with the same number the service checks again.
    FileFieldsInterceptor([
      { name: 'file', maxCount: 1 },
      { name: 'evidence', maxCount: 1 },
    ]),
  )
  async upload(
    @UploadedFiles() files: { file?: UploadedFile[]; evidence?: UploadedFile[] },
    @Body() dto: UploadMediaDto,
    @Req() req: AuthedRequest,
  ) {
    const image = files?.file?.[0];
    const evidence = files?.evidence?.[0];
    if (!image || !evidence)
      throw new BadRequestException({
        code: 'FILES_REQUIRED',
        message: 'Both "file" (image) and "evidence" (licence evidence PDF or image) are required',
      });
    return this.uploads.upload({
      image: image.buffer,
      evidence: evidence.buffer,
      vehicleConfigurationId: dto.vehicleConfigurationId,
      viewType: dto.viewType,
      angle: dto.angle,
      colorName: dto.colorName,
      altText: dto.altText,
      license: {
        licenseType: dto.licenseType,
        sourceUrl: dto.sourceUrl,
        sourceName: dto.sourceName,
        commercialUseAllowed: dto.commercialUseAllowed,
        modificationAllowed: dto.modificationAllowed,
        attributionRequired: dto.attributionRequired,
        attributionText: dto.attributionText,
        redistributionAllowed: dto.redistributionAllowed,
      },
      actorUserId: req.user.sub,
      actorIp: req.ip,
    });
  }

  @ApiOkResponse({ type: LicenceRecord })
  @ApiErrors(400, 401, 403, 404)
  @Get(':id/licence')
  licence(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    return this.uploads.licenceOf(id, req.user.sub, req.ip);
  }

  @ApiOkResponse({ type: RevokeLicenceResponse })
  @ApiErrors(400, 401, 403, 404)
  @Patch(':id/licence/revoke')
  revoke(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    return this.uploads.revokeLicence(id, req.user.sub, req.ip);
  }
}
