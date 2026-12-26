import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { AI_IMAGE_BADGE, IMAGE_DISPLAY_STATUSES, ImageDisplayStatus } from '../image-display';

/**
 * A picture as the API hands it to an admin view: what the row holds, and the
 * display decision beside it. The display fields are the new axis (migration
 * 0009) and are required, because a picture with no stated display state is
 * exactly the ambiguity this axis removes.
 */
export class VehicleImageDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  id!: string;

  @ApiProperty({ enum: ['exterior', 'interior', 'detail'] })
  @IsIn(['exterior', 'interior', 'detail'])
  viewType!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 30 })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  angle!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 60 })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  colorName!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  altText!: string | null;

  @ApiProperty()
  @IsBoolean()
  isPrimary!: boolean;

  @ApiProperty({
    enum: IMAGE_DISPLAY_STATUSES,
    description: 'Whether the catalogue shows this picture today',
  })
  @IsIn(IMAGE_DISPLAY_STATUSES)
  displayStatus!: ImageDisplayStatus;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 500,
    description: 'Why the display decision was made. Required when displayStatus is displayed.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  displayStatusReason!: string | null;

  @ApiProperty({ description: 'When the display decision last changed (ISO 8601)' })
  @IsISO8601()
  displayStatusUpdatedAt!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  displayStatusUpdatedBy!: string | null;
}

/**
 * A picture the page may actually draw: the url, its alt text, and the badge it
 * owes. `displayStatus` is always 'displayed' here, because a picture that is not
 * displayed never reaches this shape.
 */
export class ServableVehicleImageDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  id!: string;

  @ApiProperty({ description: 'Storage key of the picture' })
  @IsString()
  @MaxLength(500)
  url!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  altText!: string | null;

  @ApiPropertyOptional({
    enum: [AI_IMAGE_BADGE],
    nullable: true,
    description: 'Present only for a picture generated inside this project',
  })
  @IsOptional()
  @IsIn([AI_IMAGE_BADGE])
  badge!: string | null;

  @ApiProperty({ enum: ['displayed'] })
  @IsIn(['displayed'])
  displayStatus!: 'displayed';

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  displayStatusReason!: string | null;
}
