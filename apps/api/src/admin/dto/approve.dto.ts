import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { DISPLAY_STATUSES, PUBLISH_STATUSES } from '../allowed-tables';

/* A reason of spaces only is no reason: trim before MinLength judges it. */
const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Bodies for the review console's write routes (WP12).
 *
 * A verification row is approved through fn_approve_verified(), which refuses a
 * confidence outside 90..100 (migration 0012), so the same bounds are enforced
 * here before the call: a bad number is a 400 naming the field, not a database
 * exception.
 */

const REASON = { minLength: 3, maxLength: 500 } as const;

export class ApproveDto {
  @ApiPropertyOptional({
    minimum: 90,
    maximum: 100,
    default: 100,
    description: 'Verification confidence. fn_approve_verified() accepts 90..100 only.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(90)
  @Max(100)
  confidence?: number;

  /** Required: the verification_audit row carries this text as its reason. */
  @ApiProperty({ minLength: REASON.minLength, maxLength: REASON.maxLength })
  @IsString()
  @MinLength(REASON.minLength)
  @MaxLength(REASON.maxLength)
  @Transform(trimmed)
  reason!: string;
}

export class RejectDto {
  @ApiProperty({ minLength: REASON.minLength, maxLength: REASON.maxLength })
  @IsString()
  @MinLength(REASON.minLength)
  @MaxLength(REASON.maxLength)
  @Transform(trimmed)
  reason!: string;
}

export class CompanyStatusDto {
  @ApiProperty({ description: 'Whether the company stays in the catalogue' })
  @IsBoolean()
  is_active!: boolean;
}

export class ImageDisplayDto {
  @ApiProperty({ enum: DISPLAY_STATUSES })
  @IsIn(DISPLAY_STATUSES)
  display_status!: (typeof DISPLAY_STATUSES)[number];

  /**
   * Required when a picture is put on display: the database refuses 'displayed'
   * without a reason that names the licence family (media_display_guard, 0019).
   */
  @ApiPropertyOptional({ minLength: REASON.minLength, maxLength: REASON.maxLength })
  @IsOptional()
  @IsString()
  @MinLength(REASON.minLength)
  @MaxLength(REASON.maxLength)
  @Transform(trimmed)
  reason?: string;
}

export class Model3dStatusDto {
  @ApiProperty({ enum: PUBLISH_STATUSES })
  @IsIn(PUBLISH_STATUSES)
  status!: (typeof PUBLISH_STATUSES)[number];
}

export class ReviewActionResponse {
  @ApiProperty({ example: 'asset_licenses' }) table!: string;
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'verified' }) status!: string;
}

export class CompanyStatusResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() is_active!: boolean;
}

export class ImageDisplayResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'displayed' }) display_status!: string;
}

export class Model3dStatusResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'published' }) status!: string;
}
