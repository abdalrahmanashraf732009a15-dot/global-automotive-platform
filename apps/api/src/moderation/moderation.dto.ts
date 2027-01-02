import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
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

/* A reason of spaces only is no reason: trim before MinLength judges it. */
const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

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
  @Transform(trimmed)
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
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 25;
}

export class RevokePenaltyDto {
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  @Transform(trimmed)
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
  /** Present on the admin list rows; create/revoke return the narrower row. */
  @ApiProperty({ required: false, type: String, nullable: true, format: 'uuid' })
  revoked_by?: string | null;
  /** Present on the admin list rows; create/revoke return the narrower row. */
  @ApiProperty({ required: false, type: String, nullable: true })
  revoke_reason?: string | null;
  /** Present only when a penalty is created: the next escalation suggested by history. */
  @ApiProperty({ required: false, enum: PENALTY_LEVELS })
  suggestedLevel?: PenaltyLevel;
}

export class PenaltyList {
  @ApiProperty() total!: number;
  @ApiProperty({ type: PenaltyResponse, isArray: true }) items!: PenaltyResponse[];
}

/** One row of GET /moderation/me/penalties: the caller's own penalty history. */
export class MyPenaltyResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: PENALTY_LEVELS }) level!: PenaltyLevel;
  @ApiProperty() reason!: string;
  @ApiProperty({ format: 'date-time' }) starts_at!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  expires_at!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  revoked_at!: string | null;
  @ApiProperty({ type: String, nullable: true }) revoke_reason!: string | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiProperty() active!: boolean;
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
  @Transform(trimmed)
  reason!: string;
}

export class OfferReportListQuery {
  @IsOptional() @IsIn(['open', 'resolved', 'dismissed']) status?: 'open' | 'resolved' | 'dismissed';
  @IsOptional() @IsUUID() offerId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 25;
}

export class ResolveOfferReportDto {
  @ApiProperty({ enum: ['resolved', 'dismissed'] })
  @IsIn(['resolved', 'dismissed'])
  action!: 'resolved' | 'dismissed';
  /**
   * Optional moderator comment (reviewer decision): when written it is
   * stored on the report and shown in admin; the recorded resolution
   * reason is the decision type itself, not this text.
   */
  @ApiProperty({ required: false, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trimmed)
  comment?: string;
  /** Deprecated alias of `comment`, accepted so older clients keep working. */
  @ApiProperty({ required: false, maxLength: 500, deprecated: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trimmed)
  reason?: string;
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
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) resolved_by!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  resolved_at!: string | null;
  /** The decision type that closed the report, recorded as its reason. */
  @ApiProperty({ enum: ['resolved', 'dismissed', null], nullable: true })
  resolution_reason!: 'resolved' | 'dismissed' | null;
  /** Optional moderator comment, shown in admin when written. */
  @ApiProperty({ type: String, nullable: true }) resolution_comment!: string | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}

/** The narrower row returned when a buyer first reports an offer. */
export class OfferReportCreatedResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) offer_id!: string;
  @ApiProperty({ format: 'uuid' }) reporter_id!: string;
  @ApiProperty({ enum: OFFER_REPORT_CATEGORIES }) category!: OfferReportCategory;
  @ApiProperty() reason!: string;
  @ApiProperty({ enum: ['open', 'resolved', 'dismissed'] }) status!: string;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}

/** One admin queue row: the report plus the offer/dealer context shown inline. */
export class OfferReportListItemResponse extends OfferReportResponse {
  @ApiProperty({
    enum: ['draft', 'in_review', 'published', 'sold', 'suspended', 'expired'],
  })
  offer_status!: string;
  /** PostgreSQL numeric, serialized as a string so no precision is lost. */
  @ApiProperty() price_amount!: string;
  @ApiProperty() currency_code!: string;
  @ApiProperty() city!: string;
  @ApiProperty() market_name!: string;
  @ApiProperty() manufacturer!: string;
  @ApiProperty({ type: String, nullable: true }) part_model!: string | null;
  @ApiProperty() dealer_name!: string;
  @ApiProperty({ type: String, nullable: true }) dealer_slug!: string | null;
  @ApiProperty() open_report_count!: number;
}

export class OfferReportList {
  @ApiProperty() total!: number;
  @ApiProperty({ type: OfferReportListItemResponse, isArray: true })
  items!: OfferReportListItemResponse[];
}

export class ResolveOfferReportResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) offer_id!: string;
  @ApiProperty({ enum: ['resolved', 'dismissed'] }) status!: 'resolved' | 'dismissed';
  /** The decision type, recorded as the resolution reason. */
  @ApiProperty({ enum: ['resolved', 'dismissed'] }) reason!: 'resolved' | 'dismissed';
  @ApiProperty({ enum: ['resolved', 'dismissed'] })
  resolution_reason!: 'resolved' | 'dismissed';
  /** Optional moderator comment, null when none was written. */
  @ApiProperty({ type: String, nullable: true }) comment!: string | null;
  @ApiProperty({ type: String, nullable: true }) resolution_comment!: string | null;
  @ApiProperty() offer_suspended!: boolean;
}
