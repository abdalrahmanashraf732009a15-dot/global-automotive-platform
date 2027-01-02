import { ApiProperty } from '@nestjs/swagger';

/** Response shapes for the service-centre directory, exactly as the service returns them. */

export class ServiceCenter {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) name_ar!: string | null;
  @ApiProperty() market_code!: string;
  @ApiProperty({ type: String, nullable: true }) city!: string | null;
  @ApiProperty({ type: String, nullable: true }) address!: string | null;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ type: String, nullable: true }) website!: string | null;
  @ApiProperty({ type: String, nullable: true }) latitude!: string | null;
  @ApiProperty({ type: String, nullable: true }) longitude!: string | null;
  @ApiProperty({ type: 'object', additionalProperties: true })
  opening_hours!: Record<string, unknown>;
  @ApiProperty({ type: [String] }) services!: string[];
  @ApiProperty({ type: [String] }) badges!: string[];
  @ApiProperty() verification_status!: string;
}

export class ServiceCenterList {
  @ApiProperty({ type: ServiceCenter, isArray: true }) data!: ServiceCenter[];
  @ApiProperty() count!: number;
}
