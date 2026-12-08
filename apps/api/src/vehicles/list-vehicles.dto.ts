import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

/** The catalogue's list query. Every filter runs in SQL: the web app may not filter a page
 *  it has already fetched, because a page is not the catalogue.
 *
 *  Free text is `q`, and `q` is the only text parameter. There is deliberately no `search`
 *  alias: the validation pipe runs with `forbidNonWhitelisted`, so a request that sends
 *  `search=` is refused with 400 rather than quietly returning the whole catalogue. The web
 *  app and the CI check (tools/ci/check-imported-catalogue.mjs) both send `q`. */
export class ListVehiclesDto {
  @ApiPropertyOptional({
    description:
      'Free text over the make, the model and the variant name. Case-insensitive, substring, and Arabic letter variants are folded, so "كورلا" finds "كورولا".',
    maxLength: 80,
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({ description: 'Brand slug, for example "honda"', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-z0-9-]+$/, { message: 'make must be a lowercase slug' })
  make?: string;

  @ApiPropertyOptional({ minimum: 1900, maximum: 2100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional({ description: 'Market code, for example "EG"', maxLength: 10 })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  market?: string;

  @ApiPropertyOptional({
    description:
      'One member of the closed body-style set (Sedan, SUV, Crossover, Hatchback, MPV, Pickup, Coupe, Roadster), in any case: the value is canonicalised before it is matched (body-style.ts), so "suv" and "SUV" are the same choice and return the same rows. A row whose source prints no body style cannot match.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  bodyStyle?: string;

  @ApiPropertyOptional({ enum: ['petrol', 'diesel', 'hybrid', 'electric'] })
  @IsOptional()
  @IsIn(['petrol', 'diesel', 'hybrid', 'electric'])
  fuel?: string;

  @ApiPropertyOptional({ enum: ['manual', 'automatic', 'cvt', 'dct'] })
  @IsOptional()
  @IsIn(['manual', 'automatic', 'cvt', 'dct'])
  transmission?: string;

  @ApiPropertyOptional({ enum: ['AWD', 'FWD', 'RWD'] })
  @IsOptional()
  @IsIn(['AWD', 'FWD', 'RWD'])
  drivetrain?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 5, description: 'Minimum EFFECTIVE content level' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  minLevel?: number;

  @ApiPropertyOptional({
    enum: ['relevance', 'make', 'year_desc', 'year_asc'],
    default: 'relevance',
    description: 'relevance is make, then model, then newest year first',
  })
  @IsOptional()
  @IsIn(['relevance', 'make', 'year_desc', 'year_asc'])
  sort: string = 'relevance';

  @ApiPropertyOptional({
    minimum: 0,
    maximum: 100,
    default: 20,
    description:
      'Rows in this page. 0 returns the facets and no items, for a caller that only needs the counts.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  take: number = 20;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  skip: number = 0;
}
