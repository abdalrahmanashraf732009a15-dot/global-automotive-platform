import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/* A reason of spaces only is no reason: trim before MinLength judges it. */
const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ListUsersQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 25;
  @IsOptional() @IsString() @MaxLength(320) search?: string;
  @IsOptional() @IsString() @MaxLength(30) role?: string;
}

export class SetRolesDto {
  /** Full replacement set of role codes for the user (e.g. ["user","moderator"]). */
  @ApiProperty({ type: [String], minItems: 1, example: ['user', 'moderator'] })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  roles!: string[];
}

export class ModerationListQuery {
  @IsOptional() @IsIn(['post', 'comment']) type?: 'post' | 'comment';
  @IsOptional() @IsString() @MaxLength(20) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 25;
}

/**
 * Mechanics only - no policy. The schema stores post/comment status as varchar(15)
 * with no enum, so the allowed transition set is defined here as pure mechanics:
 *   held -> published/hidden/removed (pre-moderation release),
 *   published <-> hidden, anything -> removed (terminal).
 * Thresholds, wording and auto-actions are the owner's decision.
 */
export const MODERATION_STATUSES = ['held', 'published', 'hidden', 'removed'] as const;
export type ModerationStatus = (typeof MODERATION_STATUSES)[number];

export class ModerationActionDto {
  @ApiProperty({ enum: MODERATION_STATUSES }) @IsIn(MODERATION_STATUSES) status!: ModerationStatus;
  /** Required for every transition so the audit row carries a human reason. */
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  @Transform(trimmed)
  reason!: string;
}

export class AdminUser {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ example: 'active' }) status!: string;
  @ApiProperty({ type: [String], example: ['user'] }) roles!: string[];
  @ApiProperty({ type: String, nullable: true, format: 'date-time' }) last_login_at!: string | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}

export class AdminUserDetail extends AdminUser {
  @ApiProperty({ description: 'Sessions that are not revoked and not expired' })
  active_sessions!: number;
}

export class AdminUserList {
  @ApiProperty() total!: number;
  @ApiProperty({ type: AdminUser, isArray: true }) items!: AdminUser[];
}

export class SetRolesResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: [String] }) roles!: string[];
}

export class RevokeSessionsResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ description: 'Number of sessions revoked by this call' }) sessionsRevoked!: number;
}

export class ModerationItemResponse {
  @ApiProperty({ enum: ['post', 'comment'] }) type!: 'post' | 'comment';
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) author_id!: string;
  @ApiProperty({ type: String, nullable: true }) title!: string | null;
  @ApiProperty({ type: String, nullable: true }) body!: string | null;
  @ApiProperty({ type: String, nullable: true }) image_url!: string | null;
  /** Open community reports against this post (always 0 for comments). */
  @ApiProperty() report_count!: number;
  /** Spam score/reasons that held this item for pre-moderation (0/[] when clean). */
  @ApiProperty() spam_score!: number;
  @ApiProperty({ type: [String] }) spam_reasons!: string[];
  @ApiProperty({ example: 'published' }) status!: string;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiProperty({ format: 'date-time' }) updated_at!: string;
}

export class ModerationList {
  @ApiProperty() total!: number;
  @ApiProperty({ type: ModerationItemResponse, isArray: true }) items!: ModerationItemResponse[];
}

export class ModerationActionResponse {
  @ApiProperty({ enum: ['post', 'comment'] }) type!: 'post' | 'comment';
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: MODERATION_STATUSES }) status!: string;
  @ApiProperty() reason!: string;
}

/**
 * Community report resolution (mechanics only - no policy): a report starts
 * `open` and a moderator closes it exactly once, either `resolved` (acted on)
 * or `dismissed` (no action). Closed reports never reopen through this API.
 */
export const REPORT_RESOLUTIONS = ['resolved', 'dismissed'] as const;
export type ReportResolution = (typeof REPORT_RESOLUTIONS)[number];

export class ReportListQuery {
  @IsOptional() @IsIn(['open', ...REPORT_RESOLUTIONS]) status?: 'open' | ReportResolution;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 25;
}

export class ResolveReportDto {
  @ApiProperty({ enum: REPORT_RESOLUTIONS })
  @IsIn(REPORT_RESOLUTIONS)
  action!: ReportResolution;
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
}

export class ReportItemResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) post_id!: string;
  @ApiProperty({ format: 'uuid' }) reporter_id!: string;
  @ApiProperty() reason!: string;
  @ApiProperty({ enum: ['open', ...REPORT_RESOLUTIONS] }) status!: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) resolved_by!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  resolved_at!: string | null;
  /** The decision type that closed the report, recorded as its reason. */
  @ApiProperty({ enum: [...REPORT_RESOLUTIONS, null], nullable: true })
  resolution_reason!: ReportResolution | null;
  /** Optional moderator comment, shown in admin when written. */
  @ApiProperty({ type: String, nullable: true }) resolution_comment!: string | null;
  @ApiProperty({ type: String, nullable: true }) post_title!: string | null;
  @ApiProperty({ type: String, nullable: true }) post_body!: string | null;
  @ApiProperty({ type: String, nullable: true }) post_image_url!: string | null;
  @ApiProperty({ format: 'uuid' }) post_author_id!: string;
  @ApiProperty({ type: String, nullable: true }) reporter_name!: string | null;
  @ApiProperty({ type: String, nullable: true }) reporter_handle!: string | null;
  @ApiProperty({ type: String, nullable: true }) post_author_name!: string | null;
  @ApiProperty({ type: String, nullable: true }) post_author_handle!: string | null;
  @ApiProperty({ type: String, nullable: true }) resolved_by_name!: string | null;
  @ApiProperty({ type: String, nullable: true }) resolved_by_handle!: string | null;
  @ApiProperty({ example: 'published' }) post_status!: string;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}

export class ReportList {
  @ApiProperty() total!: number;
  @ApiProperty({ type: ReportItemResponse, isArray: true }) items!: ReportItemResponse[];
}

export class ResolveReportResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) post_id!: string;
  @ApiProperty({ enum: REPORT_RESOLUTIONS }) status!: ReportResolution;
  /** The decision type, recorded as the resolution reason. */
  @ApiProperty({ enum: REPORT_RESOLUTIONS }) reason!: ReportResolution;
  @ApiProperty({ enum: REPORT_RESOLUTIONS }) resolution_reason!: ReportResolution;
  /** Optional moderator comment, null when none was written. */
  @ApiProperty({ type: String, nullable: true }) comment!: string | null;
  @ApiProperty({ type: String, nullable: true }) resolution_comment!: string | null;
}
