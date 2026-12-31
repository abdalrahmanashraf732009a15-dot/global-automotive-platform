import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PENALTY_LEVELS, PenaltyLevel } from './moderation.domain';

/**
 * Penalties (warn / suspend / ban) and part-offer reports (بلاغات عروض).
 * Mechanics only, mirroring admin.dto: a report starts `open` and a moderator
 * closes it exactly once; a penalty expires or is revoked, never edited.
 */

export class CreatePenaltyDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() userId!: string;
  @ApiProperty({ enum: PENALTY_LEVELS }) @IsIn(PENALTY_LEVELS) level!: PenaltyLevel;
  /** Required so the audit row and the user-facing notice carry a human reason. */
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
  /**
   * Days until expiry. Omit for the level default (warn 30, suspend 7, ban
   * permanent). A suspension always expires; a ban with a duration is a
   * long suspension in effect.
   */
  @ApiProperty({ required: false, minimum: 1, maximum: 3650 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  durationDays?: number;
}

export class PenaltyListQuery {
  @IsOptional() @IsUUID() userId?: string;
  @IsOptional() @IsIn(['active', 'expired', 'revoked', 'all']) status?:
    'active' | 'expired' | 'revoked' | 'all';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 25;
}

export class RevokePenaltyDto {
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class PenaltyResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) user_id!: string;
  @ApiProperty({ enum: PENALTY_LEVELS }) level!: PenaltyLevel;
  @ApiProperty() reason!: string;
  @ApiProperty({ format: 'uuid' }) issued_by!: string;
  @ApiProperty({ format: 'date-time' }) starts_at!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  expires_at!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  revoked_at!: string | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}

export class PenaltyList {
  @ApiProperty() total!: number;
  @ApiProperty({ type: PenaltyResponse, isArray: true }) items!: PenaltyResponse[];
}

export const OFFER_REPORT_CATEGORIES = [
  'scam',
  'wrong_part',
  'wrong_price',
  'unavailable',
  'abusive',
  'other',
] as const;
export type OfferReportCategory = (typeof OFFER_REPORT_CATEGORIES)[number];

export class CreateOfferReportDto {
  @ApiProperty({ enum: OFFER_REPORT_CATEGORIES })
  @IsIn(OFFER_REPORT_CATEGORIES)
  category!: OfferReportCategory;
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class OfferReportListQuery {
  @IsOptional() @IsIn(['open', 'resolved', 'dismissed']) status?: 'open' | 'resolved' | 'dismissed';
  @IsOptional() @IsUUID() offerId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 25;
}

export class ResolveOfferReportDto {
  @ApiProperty({ enum: ['resolved', 'dismissed'] })
  @IsIn(['resolved', 'dismissed'])
  action!: 'resolved' | 'dismissed';
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
  /** With `resolved`: also suspend the reported offer in the same transaction. */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  suspendOffer?: boolean;
}

export class OfferReportResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) offer_id!: string;
  @ApiProperty({ format: 'uuid' }) reporter_id!: string;
  @ApiProperty({ enum: OFFER_REPORT_CATEGORIES }) category!: OfferReportCategory;
  @ApiProperty() reason!: string;
  @ApiProperty({ enum: ['open', 'resolved', 'dismissed'] }) status!: string;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}

export class OfferReportList {
  @ApiProperty() total!: number;
  @ApiProperty({ type: OfferReportResponse, isArray: true }) items!: OfferReportResponse[];
}

export class ResolveOfferReportResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) offer_id!: string;
  @ApiProperty({ enum: ['resolved', 'dismissed'] }) status!: 'resolved' | 'dismissed';
  @ApiProperty() reason!: string;
  @ApiProperty() offer_suspended!: boolean;
}
