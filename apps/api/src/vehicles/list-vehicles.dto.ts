import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

/** A repeated query key arrives as a list; a single one arrives as a string. Both
 *  are one shape here, so the service only ever sees a list. */
const toArray = ({ value }: { value: unknown }): string[] | undefined => {
  if (value === undefined || value === null) return undefined;
  if (Array.isArray(value)) return value as string[];
  return [String(value)];
};

/** One filter, one key. A request that carries both the exact key and its
 *  multi-value sibling is refused: either reading would be a silent choice between
 *  two meanings. */
@ValidatorConstraint({ name: 'noMixedPair', async: false })
class NoMixedPair implements ValidatorConstraintInterface {
  validate(_value: unknown, args: ValidationArguments): boolean {
    const other = args.constraints[0] as string;
    return (args.object as Record<string, unknown>)[other] === undefined;
  }
  defaultMessage(args: ValidationArguments): string {
    return `${args.property} and ${args.constraints[0]} cannot be combined`;
  }
}

export class ListVehiclesDto {
  @ApiPropertyOptional({ description: 'Brand slug, for example "honda"', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-z0-9-]+$/, { message: 'make must be a lowercase slug' })
  make?: string;

  @ApiPropertyOptional({
    description: 'Free text over the make, the model and the trim, for example "civic"',
    maxLength: 64,
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  q?: string;

  @ApiPropertyOptional({
    description: 'Model slug, for example "honda-civic-type-r"',
    maxLength: 64,
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-z0-9-]+$/, { message: 'model must be a lowercase slug' })
  model?: string;

  @ApiPropertyOptional({ description: 'Body style, for example "coupe"', maxLength: 32 })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Matches(/^[a-z0-9-]+$/, { message: 'body must be a lowercase slug' })
  @Validate(NoMixedPair, ['bodyLike'])
  body?: string;

  /* Egypt only (order 060 WP55). The catalogue has one market and no market
     dimension, so the service does not read this parameter: ?market=SA and ?market=EG
     answer with the same catalogue. The field stays accepted, and ignored, so a
     bookmarked or crawled link that carries a market is answered instead of refused,
     and its shape is still validated. */
  @ApiPropertyOptional({
    deprecated: true,
    description:
      'Ignored. The catalogue has one market (Egypt, order 060 WP55) and the service does not read this parameter.',
    maxLength: 2,
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}$/, { message: 'market must be a two-letter ISO country or region code' })
  market?: string;

  /* No price filter (order 060 WP56). A price band, a currency and the old band
     names are accepted from an old link and ignored: the catalogue publishes no
     amount, so there is nothing to compare one with. They are not read by the
     service, and no response carries a price. */
  @ApiPropertyOptional({
    deprecated: true,
    description: 'Ignored. No price is published (order 060 WP56).',
    enum: ['under-50', '50-100', 'over-100'],
  })
  @IsOptional()
  @IsIn(['under-50', '50-100', 'over-100'])
  price?: string;

  @ApiPropertyOptional({ minimum: 1900, maximum: 2100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  year?: number;

  /* The two figures the catalogue card already prints, and the advanced search
     filters on them. Each is matched against the record's own value, as the source
     states it and case-insensitively, because those columns hold free text rather
     than an enum. */
  @ApiPropertyOptional({
    description: 'Fuel type as the record states it, for example "petrol" (case-insensitive)',
    maxLength: 32,
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Validate(NoMixedPair, ['fuelAny'])
  fuel?: string;

  @ApiPropertyOptional({
    description:
      'Transmission type as the record states it, for example "manual" (case-insensitive)',
    maxLength: 32,
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Validate(NoMixedPair, ['transmissionAny'])
  transmission?: string;

  @ApiPropertyOptional({
    deprecated: true,
    description: 'Ignored. No price is published (order 060 WP56).',
    maxLength: 3,
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a three-letter uppercase code' })
  currency?: string;

  @ApiPropertyOptional({
    deprecated: true,
    minimum: 0,
    description: 'Ignored. No price is published (order 060 WP56).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  priceMin?: number;

  @ApiPropertyOptional({
    deprecated: true,
    minimum: 0,
    description: 'Ignored. No price is published (order 060 WP56).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  priceMax?: number;

  /* The price orders are gone (order 060 WP56) and an old link that carries one is
     answered in the catalogue order instead of being refused: a sort is not a
     filter, and falling back changes what the visitor sees rather than hiding it. */
  @ApiPropertyOptional({
    enum: ['make', 'price-asc', 'price-desc', 'year-desc', 'year-asc', 'power-desc', 'weight-asc'],
    default: 'make',
    description:
      'Order of the page. "make" is the catalogue order this route has always used; every other order puts the rows that carry the figure first, so a null is never read as zero. The price orders are retired and answer in the catalogue order.',
  })
  @IsOptional()
  @IsIn(['make', 'price-asc', 'price-desc', 'year-desc', 'year-asc', 'power-desc', 'weight-asc'])
  sort: string = 'make';

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 5,
    description: 'Minimum EFFECTIVE content level (see GET /vehicles/:id)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  minLevel?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  take: number = 20;

  @ApiPropertyOptional({ minimum: 0, maximum: 1_000_000, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  skip: number = 0;

  /* ---- Catalogue server search (decisions D1-D15) ------------------------- */

  /** Body style, partial, repeatable. Values are trimmed and lowercased before
   *  the match, and `%`, `_` and `\` are read as characters, not wildcards. */
  @ApiPropertyOptional({
    description: 'Body style, partial match, repeatable (max 50 values).',
    maxItems: 50,
    type: [String],
  })
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  bodyLike?: string[];

  /** Fuel type, exact, repeatable: the same comparison `fuel` makes, over
   *  several values at once. */
  @ApiPropertyOptional({
    description: 'Fuel type, exact, repeatable (max 50 values).',
    maxItems: 50,
    type: [String],
  })
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  fuelAny?: string[];

  /** Transmission type, exact, repeatable. Free text in the records, kept as
   *  written: "petrol" and "petrol (gasoline)" are two different values. */
  @ApiPropertyOptional({
    description: 'Transmission type, exact, repeatable (max 50 values).',
    maxItems: 50,
    type: [String],
  })
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  transmissionAny?: string[];

  @ApiPropertyOptional({
    minimum: 1900,
    maximum: 2100,
    description: 'First model year, inclusive.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  yearFrom?: number;

  @ApiPropertyOptional({
    minimum: 1900,
    maximum: 2100,
    description: 'Last model year, inclusive.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  yearTo?: number;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: 2000,
    description:
      'Minimum power in hp. A row that states no power counts as 0, which is what the catalogue page shows. 0 means no filter.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2000)
  minPower?: number;

  @ApiPropertyOptional({
    description:
      'One of the catalogue page tabs. "sporty" matches any segment containing "sport", so it includes "sports" - the page has always behaved that way.',
    enum: ['suv', 'sports', 'luxury', 'electric', 'sporty', 'hybrid'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['suv', 'sports', 'luxury', 'electric', 'sporty', 'hybrid'])
  category?: string;

  /** Adds a unique column to the catalogue order, so a page boundary is
   *  deterministic. The catalogue page always sends it; /search and every older
   *  caller never do, and the shared order map is not touched. */
  @ApiPropertyOptional({
    description: 'Append a unique column to the catalogue order. Sent by the catalogue page only.',
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  stableOrder?: boolean;

  /** Drivetrain name as the record states it (FWD/RWD/AWD/4WD), exact,
   *  repeatable, case-insensitive like fuel and transmission. */
  @ApiPropertyOptional({
    description: 'Drivetrain, exact, repeatable (max 50 values).',
    maxItems: 50,
    type: [String],
  })
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  drivetrainAny?: string[];

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 12,
    description: 'Minimum seats. A row stating no seats does not match.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  minSeats?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 8,
    description: 'Exact doors. A row stating no doors does not match.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(8)
  doors?: number;
}
