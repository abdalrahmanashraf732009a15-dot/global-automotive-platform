import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class VehicleSummary {
  @ApiProperty() id!: string;
  @ApiProperty() make!: string;
  @ApiProperty() makeSlug!: string;
  @ApiProperty() model!: string;
  @ApiProperty() modelSlug!: string;
  @ApiProperty() year!: number;
  @ApiProperty() trim!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) bodyStyle!: string | null;
  @ApiProperty({ description: 'Level stored in the database (1 to 5)' })
  storedContentLevel!: number;
  @ApiProperty({
    description:
      'Level the API will show: the stored level, capped by the licensed evidence that exists right now',
  })
  contentLevel!: number;
  @ApiProperty({ example: 'verified' }) verificationStatus!: string;
}

export class VehicleSource {
  @ApiProperty() name!: string;
  /** Schema-nullable: a source without a printed URL renders as plain text. */
  @ApiProperty({ type: String, nullable: true }) url!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) retrievedAt!: string | null;
}

export class VehicleDetail extends VehicleSummary {
  @ApiProperty() market!: string;
  @ApiProperty({ type: Object }) engine!: Record<string, unknown>;
  @ApiProperty({ type: Object, nullable: true }) drivetrain!: Record<string, unknown> | null;
  @ApiPropertyOptional({ type: Object, nullable: true }) transmission!: Record<
    string,
    unknown
  > | null;
  @ApiPropertyOptional({ type: Object, nullable: true }) dimensions!: Record<
    string,
    unknown
  > | null;
  @ApiProperty({ type: VehicleSource, isArray: true }) sources!: VehicleSource[];
  @ApiProperty({
    type: Object,
    isArray: true,
    description: 'Only images with an approved licence. Empty when none exist.',
  })
  media!: unknown[];
}

export class VehicleList {
  @ApiProperty({ type: VehicleSummary, isArray: true }) items!: VehicleSummary[];
  @ApiProperty() total!: number;
  @ApiProperty() take!: number;
  @ApiProperty() skip!: number;
}
