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
  @ApiProperty({
    description:
      "How many specifications are stored for this configuration. The count is the database's, never a literal.",
  })
  specCount!: number;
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
  @ApiProperty({ type: Object }) drivetrain!: Record<string, unknown>;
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
  @ApiProperty({ enum: ['alphabetical', 'relevance'] }) sort!: 'alphabetical' | 'relevance';
}

class FacetPair {
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
}

class ModelFacet {
  @ApiProperty() makeSlug!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
}

class YearRange {
  @ApiProperty({ type: Number, nullable: true }) from!: number | null;
  @ApiProperty({ type: Number, nullable: true }) to!: number | null;
}

/** The values the filter controls can offer. Every list comes from the catalogue, so a
 *  control never offers a value that no car has, and never hides one that a car has. */
export class VehicleFacets {
  @ApiProperty({ type: FacetPair, isArray: true }) markets!: { code: string; name: string }[];
  @ApiProperty({ type: FacetPair, isArray: true }) brands!: { slug: string; name: string }[];
  @ApiProperty({ type: ModelFacet, isArray: true }) models!: ModelFacet[];
  @ApiProperty({ type: String, isArray: true }) bodyStyles!: string[];
  @ApiProperty({ type: String, isArray: true }) fuels!: string[];
  @ApiProperty({ type: String, isArray: true }) transmissions!: string[];
  @ApiProperty({ type: String, isArray: true }) drivetrains!: string[];
  @ApiProperty({ type: YearRange }) years!: { from: number | null; to: number | null };
}
