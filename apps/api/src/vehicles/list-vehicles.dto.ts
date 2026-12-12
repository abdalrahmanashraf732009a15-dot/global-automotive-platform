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

  @ApiPropertyOptional({ description: 'Body style, for example "coupe"', maxLength: 32 })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Matches(/^[a-z0-9-]+$/, { message: 'body must be a lowercase slug' })
  body?: string;

  @ApiPropertyOptional({ description: 'Market code, for example "US" or "EU"', maxLength: 2 })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}$/, { message: 'market must be a two-letter ISO country or region code' })
  market?: string;

  /* No vehicle in the catalogue carries a price yet: the schema keeps prices on
     parts listings, not on a car. The band is accepted so the search keeps its
     shape, and the response says it was not applied rather than returning an
     empty list that would read as "no car matches" when the truth is "no price
     is recorded". */
  @ApiPropertyOptional({ enum: ['under-50', '50-100', 'over-100'] })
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
