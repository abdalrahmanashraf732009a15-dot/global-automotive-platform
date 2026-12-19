import { ApiProperty } from '@nestjs/swagger';
import type { VerificationStatus } from '@gap/db/src/db-types';

const statuses: VerificationStatus[] = [
  'unverified',
  'in_review',
  'verified',
  'rejected',
  'deprecated',
];

export class VerificationAuditEntry {
  @ApiProperty({ type: String, description: 'Audit sequence ID, serialized as text' }) id!: string;
  @ApiProperty({ type: String }) table_name!: string;
  @ApiProperty({ type: String, format: 'uuid' }) record_id!: string;
  @ApiProperty({ type: String, enum: [...statuses, null], nullable: true })
  old_status!: VerificationStatus | null;
  @ApiProperty({ enum: statuses }) new_status!: VerificationStatus;
  @ApiProperty({ type: 'integer', minimum: 0, maximum: 100, nullable: true }) confidence_level!:
    number | null;
  @ApiProperty({ type: String, nullable: true }) reviewer!: string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({ type: String, format: 'date-time' }) at!: Date;
}

export class VerificationStatusResponse {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ enum: statuses }) verification_status!: VerificationStatus;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) verified_by!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) verified_at!: Date | null;
  @ApiProperty({
    oneOf: [
      { $ref: '#/components/schemas/VerificationAuditEntry' },
      { type: 'object', nullable: true, enum: [null] },
    ],
    description: 'Latest audit entry, if any',
  })
  latest_audit!: VerificationAuditEntry | null;
}
