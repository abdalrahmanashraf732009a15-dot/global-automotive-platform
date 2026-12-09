import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class VehicleSummary {
  @ApiProperty() id!: string;
  @ApiProperty() make!: string;
  @ApiProperty() makeSlug!: string;
  @ApiProperty() model!: string;
  @ApiProperty() modelSlug!: string;
  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Model year, or null when the record does not print one. A year is never invented to fill this.',
  })
  year!: number | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Trim name, or null for a model-level record.',
  })
  trim!: string | null;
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
  @ApiProperty({ example: 'EG', description: 'Market code the record belongs to' })
  market!: string;
  @ApiProperty({ example: 'Egypt', description: 'Market name as stored' })
  marketName!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Fuel as stored on the engine, or null when the record does not state one',
  })
  fuel!: string | null;
}

export class VehicleSource {
  @ApiProperty() name!: string;
  /** Schema-nullable: a source without a printed URL renders as plain text. */
  @ApiProperty({ type: String, nullable: true }) url!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) retrievedAt!: string | null;
}

export class VehicleSpec {
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) unit!: string | null;
  @ApiProperty({ type: String, nullable: true }) category!: string | null;
  @ApiProperty({
    enum: ['value', 'unknown'],
    description:
      'Whether the row states a value or states that none is recorded. A row with no value is never reported as zero.',
  })
  state!: 'value' | 'unknown';
  @ApiProperty({ type: Number, nullable: true }) valueNumber!: number | null;
  @ApiProperty({ type: String, nullable: true }) valueText!: string | null;
  @ApiProperty() verificationStatus!: string;
  @ApiProperty({ type: String, nullable: true }) sourceName!: string | null;
  @ApiProperty({ type: String, nullable: true }) sourceUrl!: string | null;
  @ApiProperty({ type: String, nullable: true }) retrievedAt!: string | null;
  @ApiProperty() updatedAt!: string;
}

export class VehicleGeneration {
  @ApiProperty({ type: String, nullable: true }) code!: string | null;
  @ApiProperty({ type: Number, nullable: true }) startYear!: number | null;
  @ApiProperty({ type: Number, nullable: true }) endYear!: number | null;
  @ApiProperty({ type: Number, nullable: true }) modelYear!: number | null;
  @ApiProperty() market!: string;
}

export class VehicleSpecValue {
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) unit!: string | null;
  @ApiProperty({ type: Number, nullable: true }) valueNumber!: number | null;
  @ApiProperty({ type: String, nullable: true }) valueText!: string | null;
}

export class VehicleTrimRow {
  @ApiProperty() id!: string;
  @ApiProperty({ type: String, nullable: true }) trim!: string | null;
  @ApiProperty({ type: Number, nullable: true }) modelYear!: number | null;
  @ApiProperty() market!: string;
  @ApiProperty() specCount!: number;
  @ApiProperty({ description: 'True for the configuration this detail was requested for' })
  current!: boolean;
  @ApiProperty({
    type: VehicleSpecValue,
    isArray: true,
    description: 'Only the specifications that hold a value; absences are left out',
  })
  specs!: VehicleSpecValue[];
}

export class VehicleDetail extends VehicleSummary {
  @ApiProperty({ type: VehicleSpec, isArray: true })
  specs!: VehicleSpec[];
  @ApiProperty({ type: VehicleGeneration, isArray: true })
  generations!: VehicleGeneration[];
  @ApiProperty({
    type: VehicleTrimRow,
    isArray: true,
    description: 'Every configuration of the same model, for comparison inside the model',
  })
  trims!: VehicleTrimRow[];
  @ApiProperty({ type: String, nullable: true, description: 'The newest write across the row' })
  updatedAt!: string | null;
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
export class SlugPair {
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
}

export class VehicleFacets {
  @ApiProperty({ type: FacetPair, isArray: true }) markets!: { code: string; name: string }[];
  @ApiProperty({ type: SlugPair, isArray: true }) brands!: { slug: string; name: string }[];
  @ApiProperty({ type: ModelFacet, isArray: true }) models!: ModelFacet[];
  @ApiProperty({ type: String, isArray: true }) bodyStyles!: string[];
  @ApiProperty({ type: String, isArray: true }) fuels!: string[];
  @ApiProperty({ type: String, isArray: true }) transmissions!: string[];
  @ApiProperty({ type: String, isArray: true }) drivetrains!: string[];
  @ApiProperty({ type: YearRange }) years!: { from: number | null; to: number | null };
}
