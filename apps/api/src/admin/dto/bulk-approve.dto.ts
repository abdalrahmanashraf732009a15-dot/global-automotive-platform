import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/**
 * Bulk approval is capped at 500 rows per call (order 042).
 *
 * The cap is the contract, not a UI hint: a larger request is refused here with
 * VALIDATION_FAILED before any row is touched, so a single call cannot walk a
 * whole table past the review it was supposed to get.
 */
export const BULK_APPROVE_LIMIT = 500;

export class BulkApproveDto {
  @ApiProperty({ type: [String], minItems: 1, maxItems: BULK_APPROVE_LIMIT })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BULK_APPROVE_LIMIT)
  @IsUUID('all', { each: true })
  ids!: string[];

  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @ApiProperty({ minimum: 90, maximum: 100, default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(90)
  @Max(100)
  confidence?: number;
}

export class BulkFailure {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'LICENCE_EVIDENCE_REQUIRED' }) code!: string;
  @ApiProperty() message!: string;
}

export class BulkApproveResponse {
  @ApiProperty({ example: 'asset_licenses' }) table!: string;
  @ApiProperty() approved!: number;
  @ApiProperty() requested!: number;
  @ApiProperty({ type: BulkFailure, isArray: true }) failed!: BulkFailure[];
}
