import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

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
  fuel?: string;

  @ApiPropertyOptional({
    description:
      'Transmission type as the record states it, for example "manual" (case-insensitive)',
    maxLength: 32,
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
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
    enum: ['make', 'price-asc', 'price-desc', 'year-desc', 'year-asc', 'power-desc'],
    default: 'make',
    description:
      'Order of the page. "make" is the catalogue order this route has always used; every other order puts the rows that carry the figure first, so a null is never read as zero. The price orders are retired and answer in the catalogue order.',
  })
  @IsOptional()
  @IsIn(['make', 'price-asc', 'price-desc', 'year-desc', 'year-asc', 'power-desc'])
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

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  skip: number = 0;
}
