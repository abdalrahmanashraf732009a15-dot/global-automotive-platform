import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class VehicleSummary {
  @ApiProperty() id!: string;
  @ApiProperty() make!: string;
  @ApiProperty() makeSlug!: string;
  @ApiProperty() model!: string;
  @ApiProperty() modelSlug!: string;
  /* The model year and the trim name the record publishes. Both are nullable in
     the schema (migration 0007): a record that states no year, or names no trim,
     stays in the catalogue and carries null here. Null is not a default year and
     not an empty name; the client prints its dash and the API never invents one. */
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'The model year the record publishes. Null when the record states none.',
  })
  year!: number | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The trim name the record publishes. Null when the record names none.',
  })
  trim!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) bodyStyle!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) bodySubtype?: string | null;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'Canonical editorial segment (city, compact, midsize, luxury, sports...), separate from body style. Null when unresolved.',
  })
  segment?: string | null;
  @ApiProperty({ description: 'Level stored in the database (1 to 5)' })
  storedContentLevel!: number;
  @ApiProperty({
    description:
      'Level the API will show: the stored level, capped by the licensed evidence that exists right now',
  })
  contentLevel!: number;
  @ApiProperty({ example: 'verified' }) verificationStatus!: string;
  /* The figures a catalogue card prints. Every one of them is nullable in the
     schema, and a null here means the record does not carry that figure: the
     client draws nothing in its place rather than a zero. */
  @ApiPropertyOptional({ type: Number, nullable: true }) displacementCc?: number | null;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'The engine name the record states. Null when it names none.',
  })
  engineName?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) fuelType?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) electrification?: string | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) cylinders?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) powerHp?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) powerKw?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) torqueNm?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) powerPs?: number | null;
  @ApiPropertyOptional({ type: String, nullable: true }) powerBasis?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) torqueBasis?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) transmissionType?: string | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) transmissionGears?: number | null;
  @ApiPropertyOptional({ type: String, nullable: true }) drivetrainName?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) transmissionCode?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) drivetrainCode?: string | null;
  /* No price is published (order 060 WP56). The amount stays in the database for
     the later commercial phase; it is not part of this response, so a client cannot
     render one and a page cannot leak one. */
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Seconds, 0-100 km/h, as the source record states it',
  })
  acceleration0To100?: number | null;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Seats the record states. Null when it states none.',
  })
  seats?: number | null;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Doors the record states. Null when it states none.',
  })
  doors?: number | null;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Top speed in km/h as the record states it. Null when it states none.',
  })
  topSpeedKmh?: number | null;
  /* The dimensions the compare board prints from the list answer; null when the
     record states none, never a zero. */
  @ApiPropertyOptional({ type: Number, nullable: true }) lengthMm?: number | null;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    deprecated: true,
    description: 'Deprecated alias of widthBodyMm. Never filled from the undefined legacy width.',
  })
  widthMm?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) widthBodyMm?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) widthWithMirrorsMm?: number | null;
  @ApiPropertyOptional({ type: String, nullable: true }) widthMirrorsState?: string | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) heightMm?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) wheelbaseMm?: number | null;
  /* The primary published image whose licence is approved, as the media table's
     storage key. Null when the car has no such image: the card then draws its
     placeholder, and no unlicensed picture is served. */
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Storage key of the primary licensed image, or null when there is none',
  })
  imageKey?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) imageAlt?: string | null;
  @ApiPropertyOptional({
    type: Boolean,
    description:
      'True when the picture is an illustration made for this project rather than a photograph of the car',
  })
  imageIllustrative?: boolean;
}

export class VehicleFieldSource {
  @ApiProperty() fieldCode!: string;
  @ApiProperty() resolutionStatus!: string;
  @ApiProperty({ type: String, nullable: true }) sourceUrl!: string | null;
  @ApiProperty({ type: String, nullable: true }) retrievedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) evidenceText!: string | null;
  @ApiProperty({ type: String, nullable: true }) measurementDefinition!: string | null;
  @ApiProperty({ type: String, nullable: true }) rawValueText!: string | null;
  @ApiProperty({ type: String, nullable: true }) rawUnit!: string | null;
  /* 0067: kind and scope of the specific official check behind a documented
     not_published_by_source resolution; retrievedAt is the check date. */
  @ApiProperty({ type: String, nullable: true }) officialCheckKind!: string | null;
  @ApiProperty({ type: String, nullable: true }) officialCheckScope!: string | null;
}

export class VehicleSource {
  @ApiProperty() name!: string;
  /** Schema-nullable: a source without a printed URL renders as plain text. */
  @ApiProperty({ type: String, nullable: true }) url!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) retrievedAt!: string | null;
}

export class VehicleDetail extends VehicleSummary {
  /* 0047: a configuration may state no engine, transmission or drivetrain. The
     objects stay present so a client that reads them keeps working; their fields
     carry the NULL the record actually has. */
  @ApiProperty({ type: Object }) engine!: Record<string, unknown>;
  @ApiProperty({ type: Object, example: { code: null, name: null } })
  drivetrain!: { code: string | null; drivetrainCode: string | null; name: string | null };
  @ApiPropertyOptional({
    type: Object,
    nullable: true,
    example: { code: null, type: null, gears: null, name: null },
  })
  transmission!: {
    code: string | null;
    type: string | null;
    transmissionCode: string | null;
    gears: number | null;
    name: string | null;
  } | null;
  @ApiPropertyOptional({ type: Object, nullable: true }) dimensions!: Record<
    string,
    unknown
  > | null;
  @ApiProperty({ type: VehicleSource, isArray: true }) sources!: VehicleSource[];
  /* Qualified specification fields only: unqualified legacy/cycle-less/
     basis-less figures arrive null here, with their qualifier beside them. */
  @ApiProperty({ type: Object }) specifications!: Record<string, unknown>;
  @ApiProperty({ type: VehicleFieldSource, isArray: true })
  fieldSources!: VehicleFieldSource[];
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
