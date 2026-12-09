import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** The figure a list card may show: the cheapest official price the row has. `isStarting`
 *  says the manufacturer printed a floor ("Starting Price"), so a card must say "from" rather
 *  than present it as the price of that grade. */
export class VehicleStartingPrice {
  @ApiProperty() currency!: string;
  @ApiProperty({ type: Number, nullable: true }) amountMin!: number | null;
  @ApiProperty({ type: Number, nullable: true }) amountMax!: number | null;
  @ApiProperty({ enum: ['official', 'dealer'] }) priceKind!: string;
  @ApiProperty({ description: 'true when the source printed a starting price for this grade' })
  isStarting!: boolean;
}

export class VehicleSummary {
  @ApiProperty() id!: string;
  @ApiProperty() make!: string;
  @ApiProperty() makeSlug!: string;
  /** The brand name the manufacturer's own Arabic page prints, or null where it prints none.
   *  Sent alongside the Latin name so an Arabic list can show Arabic without a second call. */
  @ApiProperty({ type: String, nullable: true }) makeNameAr!: string | null;
  @ApiProperty() model!: string;
  @ApiProperty() modelSlug!: string;
  /** The model name that page prints, or null where it prints none. */
  @ApiProperty({ type: String, nullable: true }) modelNameAr!: string | null;
  /** null when the manufacturer's page prints no model year for this row. The dataset
   *  records the absence; the API says so instead of inventing a year. */
  @ApiProperty({ type: Number, nullable: true }) year!: number | null;
  /** The trim/variant name, null for a model-level row (a page with no per-trim table). */
  @ApiProperty({ type: String, nullable: true }) variant!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) bodyStyle!: string | null;
  @ApiProperty({
    enum: ['complete', 'partial', 'unknown'],
    description: 'Which powertrain components the source published for this row',
  })
  powertrainState!: string;
  @ApiProperty({ description: 'Level stored in the database (1 to 5)' })
  storedContentLevel!: number;
  @ApiProperty({
    description:
      'Level the API will show: the stored level, capped by the licensed evidence that exists right now',
  })
  contentLevel!: number;
  @ApiProperty({ example: 'verified' }) verificationStatus!: string;
  @ApiProperty({ description: 'Specification facts this row carries a sourced value for' })
  specsKnown!: number;
  @ApiProperty({ description: 'Specification facts the schema defines for a row' })
  specsTotal!: number;
  /** Absent when the manufacturer's page prints no price for this row. The absence is data,
   *  not a gap to fill: the interface says the price is not published. It is omitted rather
   *  than sent as null so the documented schema and the response agree for a missing price
   *  (the detail endpoint's `prices: []` is the same fact in its own shape). */
  @ApiPropertyOptional({ type: VehicleStartingPrice })
  startingPrice?: VehicleStartingPrice;
}

/** One brand that actually holds catalogue rows, with the counts behind the make filter. */
export class VehicleBrand {
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
  @ApiProperty() models!: number;
  @ApiProperty() trims!: number;
}

export class VehicleBrandList {
  @ApiProperty({ type: [VehicleBrand] }) brands!: VehicleBrand[];
}

export class VehicleSource {
  @ApiProperty() name!: string;
  /** Schema-nullable: a source without a printed URL renders as plain text. */
  @ApiProperty({ type: String, nullable: true }) url!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) retrievedAt!: string | null;
}

/** One specification fact, with the state that says why it has no value when it has none. */
export class VehicleSpec {
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) unit!: string | null;
  @ApiProperty({ enum: ['value', 'unavailable', 'not_recorded', 'unknown', 'not_applicable'] })
  state!: string;
  @ApiProperty({ type: Number, nullable: true }) valueNumber!: number | null;
  @ApiProperty({ type: String, nullable: true }) valueText!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'The printed line the value came from, or the reason the dataset recorded for its absence',
  })
  evidence!: string | null;
  @ApiProperty({ type: String, nullable: true }) retrievedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) sourceUrl!: string | null;
}

export class VehicleCompleteness {
  @ApiProperty() value!: number;
  @ApiProperty() unavailable!: number;
  @ApiProperty() not_recorded!: number;
  @ApiProperty() unknown!: number;
  @ApiProperty() not_applicable!: number;
  @ApiProperty() total!: number;
}

export class VehiclePrice {
  @ApiProperty() currency!: string;
  @ApiProperty({ description: 'true when the printed line says this is a starting price' })
  isStarting!: boolean;
  @ApiProperty({ type: Number, nullable: true }) amountMin!: number | null;
  @ApiProperty({ type: Number, nullable: true }) amountMax!: number | null;
  @ApiProperty({ enum: ['official', 'dealer'] }) priceKind!: string;
  @ApiProperty({ type: String, nullable: true }) retrievedAt!: string | null;
}

export class VehicleDetail extends VehicleSummary {
  @ApiProperty({ type: String, nullable: true }) market!: string | null;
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
  @ApiProperty({
    type: VehicleSpec,
    isArray: true,
    description: 'Every specification the schema defines, each with its state and evidence',
  })
  specs!: VehicleSpec[];
  @ApiProperty({ type: VehicleCompleteness }) completeness!: VehicleCompleteness;
  @ApiProperty({ type: VehiclePrice, isArray: true }) prices!: VehiclePrice[];
}

/** One option a filter offers, with the number of rows behind it. A shopper sees the size of a
 *  choice before making it, and a count is a fact about the catalogue rather than a guess. */
export class VehicleFacetCount {
  @ApiProperty({ example: 'SUV' }) value!: string;
  @ApiProperty({ example: 24 }) count!: number;
}

export class VehicleYearFacetCount {
  @ApiProperty({ example: 2025 }) value!: number;
  @ApiProperty({ example: 26 }) count!: number;
}

/**
 * What each filter dimension holds, counted under every other filter in force. `bodyStyleMissing`
 * and `yearMissing` are the rows that publish no value for that dimension: they cannot match a
 * filter on it, so the interface says the number out loud instead of hiding the rows silently.
 */
export class VehicleFacets {
  @ApiProperty({ type: VehicleFacetCount, isArray: true }) bodyStyle!: VehicleFacetCount[];
  @ApiProperty({ example: 76 }) bodyStyleMissing!: number;
  @ApiProperty({ type: VehicleYearFacetCount, isArray: true }) year!: VehicleYearFacetCount[];
  @ApiProperty({ example: 41 }) yearMissing!: number;
}

export class VehicleList {
  @ApiProperty({ type: VehicleSummary, isArray: true }) items!: VehicleSummary[];
  @ApiProperty() total!: number;
  @ApiProperty() take!: number;
  @ApiProperty() skip!: number;
  @ApiProperty({ type: VehicleFacets }) facets!: VehicleFacets;
  @ApiPropertyOptional({
    enum: ['available', 'unavailable', 'no_data'],
    description:
      'Present when a market filter was sent. unavailable: the market is outside the launch scope or unknown (for example DE, ME); no_data: in scope but holds no rows yet. In both cases items is empty and no other market is substituted.',
  })
  marketStatus?: 'available' | 'unavailable' | 'no_data';
}

/** One market the catalogue serves. `hasData` is computed from the catalogue, never from the
 *  fact that the market is listed: the owner's rule is that a name in a filter is not proof
 *  of coverage, so the API says how many rows exist behind each name. */
export class VehicleMarket {
  @ApiProperty({ example: 'SA' }) code!: string;
  @ApiProperty({ example: 'Saudi Arabia' }) name!: string;
  @ApiProperty({ nullable: true, type: String }) notes!: string | null;
  @ApiProperty({ description: 'In the catalogue scope the owner set (Egypt plus the GCC)' })
  inScope!: boolean;
  @ApiProperty({ description: 'True only when the catalogue holds at least one row for it' })
  hasData!: boolean;
  @ApiProperty() models!: number;
  @ApiProperty() trims!: number;
}

export class VehicleMarketList {
  @ApiProperty({ type: VehicleMarket, isArray: true }) markets!: VehicleMarket[];
}
