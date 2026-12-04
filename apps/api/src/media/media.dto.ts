import { ApiProperty } from '@nestjs/swagger';

export class MediaUploadResponse {
  @ApiProperty({ format: 'uuid' }) mediaAssetId!: string;
  @ApiProperty({ format: 'uuid' }) licenseId!: string;
}

export class LicenceRecord {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'CC-BY-4.0' }) license_type!: string;
  @ApiProperty() source_url!: string;
  @ApiProperty() source_name!: string;
  @ApiProperty() commercial_use_allowed!: boolean;
  @ApiProperty({ type: Boolean, nullable: true }) modification_allowed!: boolean | null;
  @ApiProperty({ type: Boolean, nullable: true }) attribution_required!: boolean | null;
  @ApiProperty({ type: String, nullable: true }) attribution_text!: string | null;
  @ApiProperty({ type: Boolean, nullable: true }) redistribution_allowed!: boolean | null;
  @ApiProperty({ example: 'verified' }) verification_status!: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) verified_by!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' }) verified_at!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  evidence_media_asset_id!: string | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}

export class RevokeLicenceResponse {
  @ApiProperty({ format: 'uuid' }) licenseId!: string;
  @ApiProperty({ example: true }) revoked!: true;
}
