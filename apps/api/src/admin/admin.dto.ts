import { Type } from 'class-transformer';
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

export class ListUsersQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 25;
  @IsOptional() @IsString() @MaxLength(320) search?: string;
  @IsOptional() @IsString() @MaxLength(30) role?: string;
}

export class SetRolesDto {
  /** Full replacement set of role codes for the user (e.g. ["user","moderator"]). */
  @IsArray() @ArrayMinSize(1) @IsString({ each: true }) roles!: string[];
}

export class ModerationListQuery {
  @IsOptional() @IsIn(['post', 'comment']) type?: 'post' | 'comment';
  @IsOptional() @IsString() @MaxLength(20) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 25;
}

/**
 * Mechanics only - no policy. The schema stores post/comment status as varchar(15)
 * with no enum, so the allowed transition set is defined here as pure mechanics:
 *   published <-> hidden, anything -> removed (terminal).
 * Thresholds, wording and auto-actions are the owner's decision.
 */
export const MODERATION_STATUSES = ['published', 'hidden', 'removed'] as const;
export type ModerationStatus = (typeof MODERATION_STATUSES)[number];

export class ModerationActionDto {
  @IsIn(MODERATION_STATUSES) status!: ModerationStatus;
  /** Required for every transition so the audit row carries a human reason. */
  @IsString() @MinLength(3) @MaxLength(500) reason!: string;
}
