import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

/**
 * Query filters and response shapes for the admin review console (WP12).
 *
 * The review pages read rows, licences, companies, pictures and 3D models. Every
 * filter is bounded here, and the table a request names is validated against
 * ALLOWED_TABLES in the service, so a query only ever reaches a table this
 * console is allowed to review.
 */

const PAGE = { page: 1, pageSize: 25 } as const;

export class ReviewListQuery {
  @IsOptional() @IsString() @MaxLength(40) status?: string;
  /** Substring of the row's label. Case-insensitive. */
  @IsOptional() @IsString() @MaxLength(120) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = PAGE.page;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = PAGE.pageSize;
}

export class AuditQuery {
  /** One of the seven verification tables, or omitted for all of them. */
  @IsOptional() @IsString() @MaxLength(63) table?: string;
  /** Reviewer id as the trigger recorded it (the actor's user id). */
  @IsOptional() @IsUUID() reviewer?: string;
  @IsOptional() @IsUUID() recordId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = PAGE.page;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = PAGE.pageSize;
}

export class AuditActionsQuery {
  @IsOptional() @IsString() @MaxLength(60) action?: string;
  @IsOptional() @IsUUID() actor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = PAGE.page;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = PAGE.pageSize;
}

export class CompaniesQuery {
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional() @IsIn(['active', 'inactive']) status?: 'active' | 'inactive';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = PAGE.page;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = PAGE.pageSize;
}

export class ImagesQuery {
  @IsOptional() @IsIn(['displayed', 'not_displayed']) display?: 'displayed' | 'not_displayed';
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = PAGE.page;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = PAGE.pageSize;
}

export class Models3dQuery {
  @IsOptional() @IsIn(['draft', 'in_review', 'published', 'archived']) status?: string;
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = PAGE.page;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = PAGE.pageSize;
}

/** The licence a reviewable row depends on, as the console shows it. */
export class LicenceInfo {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'CC-BY-4.0' }) type!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'One of the seven display families, or null when the licence is none of them',
  })
  family!: string | null;
  @ApiProperty({ description: 'license_is_approved(): verified, commercial use, evidence' })
  approved!: boolean;
}

/**
 * A licence, or null when the row has none.
 *
 * A nullable $ref is documented as `{type: 'object', nullable: true, allOf: [$ref]}`,
 * and that shape cannot accept null: the `type: object` sibling rejects it, so the
 * contract test would fail on every row that carries no licence. The fields are
 * named here instead, and LicenceInfo stays the description of what they hold.
 */
export const LICENCE_OR_NULL = {
  type: 'object',
  nullable: true,
  additionalProperties: true,
  description:
    'Licence facts: id, type, family (one of the seven display families or null), approved. Null when the row has no licence.',
} as const;

export class ReviewRow {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, nullable: true }) label!: string | null;
  @ApiProperty({ example: 'unverified' }) status!: string;
  @ApiProperty({ format: 'date-time' }) updated_at!: string;
  @ApiProperty(LICENCE_OR_NULL) licence!: LicenceInfo | null;
}

export class ReviewQueue {
  @ApiProperty({ example: 'asset_licenses' }) table!: string;
  @ApiProperty({ enum: ['verification', 'display', 'publish'] }) kind!: string;
  @ApiProperty({ example: 'verification_status' }) statusColumn!: string;
  @ApiProperty({ type: [String] }) statuses!: string[];
  @ApiProperty() total!: number;
  @ApiProperty({ type: ReviewRow, isArray: true }) items!: ReviewRow[];
}

export class ReviewTableSummary {
  @ApiProperty({ example: 'asset_licenses' }) table!: string;
  @ApiProperty({ enum: ['verification', 'display', 'publish'] }) kind!: string;
  @ApiProperty({ type: [String] }) statuses!: string[];
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'number' },
    example: { unverified: 4, verified: 2 },
  })
  counts!: Record<string, number>;
  @ApiProperty() total!: number;
  @ApiProperty({ description: 'Rows still waiting for a reviewer' }) pending!: number;
}

export class ReviewSummary {
  @ApiProperty({ type: ReviewTableSummary, isArray: true }) tables!: ReviewTableSummary[];
  @ApiProperty() pending!: number;
}

export class AuditRow {
  @ApiProperty({ example: '41', description: 'verification_audit id (bigserial, as text)' })
  id!: string;
  @ApiProperty({ example: 'asset_licenses' }) table_name!: string;
  @ApiProperty({ format: 'uuid' }) record_id!: string;
  @ApiProperty({ type: String, nullable: true }) old_status!: string | null;
  @ApiProperty({ example: 'verified' }) new_status!: string;
  @ApiProperty({ type: Number, nullable: true }) confidence_level!: number | null;
  @ApiProperty({ type: String, nullable: true }) reviewer!: string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({ format: 'date-time' }) at!: string;
}

export class AuditList {
  @ApiProperty() total!: number;
  @ApiProperty({ type: AuditRow, isArray: true }) items!: AuditRow[];
}

export class AuditActionRow {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) actor_user_id!: string | null;
  @ApiProperty({ example: 'admin.review.approve' }) action!: string;
  @ApiProperty({ example: 'asset_licenses' }) entity_type!: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) entity_id!: string | null;
  @ApiProperty({ type: 'object', additionalProperties: true, nullable: true })
  changes!: Record<string, unknown> | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}

export class AuditActions {
  @ApiProperty() total!: number;
  @ApiProperty({ type: AuditActionRow, isArray: true }) items!: AuditActionRow[];
}

export class CompanyRow {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() slug!: string;
  @ApiProperty({ type: String, nullable: true }) country_code!: string | null;
  @ApiProperty({ type: String, nullable: true }) website!: string | null;
  @ApiProperty() is_active!: boolean;
  @ApiProperty({ description: 'Brands under this company' }) brands!: number;
  @ApiProperty({ description: 'Models under those brands' }) models!: number;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}

export class CompaniesList {
  @ApiProperty() total!: number;
  @ApiProperty({ type: CompanyRow, isArray: true }) items!: CompanyRow[];
}

export class ImageRow {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() storage_key!: string;
  @ApiProperty({ example: 'image/jpeg' }) mime_type!: string;
  @ApiProperty({ example: '184320', description: 'File size in bytes, as text (bigint)' })
  byte_size!: string;
  @ApiProperty({ type: Number, nullable: true }) width!: number | null;
  @ApiProperty({ type: Number, nullable: true }) height!: number | null;
  @ApiProperty({ type: String, nullable: true }) alt_text!: string | null;
  @ApiProperty({ example: 'draft' }) status!: string;
  @ApiProperty({ example: 'not_displayed' }) display_status!: string;
  @ApiProperty({ type: String, nullable: true }) display_reason!: string | null;
  @ApiProperty(LICENCE_OR_NULL) licence!: LicenceInfo | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiProperty({ format: 'date-time' }) updated_at!: string;
}

export class ImagesList {
  @ApiProperty() total!: number;
  @ApiProperty({ type: ImageRow, isArray: true }) items!: ImageRow[];
}

export class Model3dRow {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() version!: number;
  @ApiProperty({ example: 'draft' }) status!: string;
  @ApiProperty({ type: Number, nullable: true }) poly_count!: number | null;
  @ApiProperty({ type: String, nullable: true }) source_note!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Brand, model and generation code' })
  vehicle!: string | null;
  @ApiProperty(LICENCE_OR_NULL) licence!: LicenceInfo | null;
  @ApiProperty({ description: 'Files attached to this model' }) assets!: number;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiProperty({ format: 'date-time' }) updated_at!: string;
}

export class Models3dList {
  @ApiProperty() total!: number;
  @ApiProperty({ type: Model3dRow, isArray: true }) items!: Model3dRow[];
}

export class ModerationCounts {
  @ApiProperty() published!: number;
  @ApiProperty() hidden!: number;
  @ApiProperty() removed!: number;
  @ApiProperty() total!: number;
}

export class AdminSummary {
  @ApiProperty({ description: 'Registered users' }) users!: number;
  @ApiProperty({ type: ModerationCounts }) moderation!: ModerationCounts;
  @ApiProperty({ type: ReviewTableSummary, isArray: true }) review!: ReviewTableSummary[];
  @ApiProperty({ description: 'Rows still waiting for a reviewer, across all eleven tables' })
  pending!: number;
  @ApiProperty({ description: 'Recorded verification decisions (verification_audit)' })
  auditEvents!: number;
}
