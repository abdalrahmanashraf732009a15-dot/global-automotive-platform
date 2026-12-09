import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

/**
 * The catalogue query. Every filter is applied only when the visitor chose it, so a car
 * whose record has no value for a field is never hidden by the mere existence of the
 * filter: the WHERE clause for a filter appears only when that filter is set.
 */
export class ListVehiclesDto {
  @ApiPropertyOptional({
    description:
      'Free text: brand, model, or several words. Each word must match the brand or the model name or slug. Arabic is matched as printed; the dataset holds no Arabic names yet, so an Arabic word finds only a record whose stored text contains it.',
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

  @ApiPropertyOptional({ description: 'Model slug, for example "civic"', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-z0-9-]+$/, { message: 'model must be a lowercase slug' })
  model?: string;

  @ApiPropertyOptional({ description: 'Market code, for example "EG"', maxLength: 8 })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  @Matches(/^[A-Za-z]{2,8}$/, { message: 'market must be a market code' })
  market?: string;

  @ApiPropertyOptional({ description: 'Body style as stored, for example "SUV"', maxLength: 40 })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  bodyStyle?: string;

  @ApiPropertyOptional({ description: 'Fuel as stored, for example "Petrol"', maxLength: 30 })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  fuel?: string;

  @ApiPropertyOptional({ description: 'Transmission type as stored, for example "automatic"' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  transmission?: string;

  @ApiPropertyOptional({ description: 'Drivetrain name as stored, for example "All-wheel drive"' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  drivetrain?: string;

  @ApiPropertyOptional({ minimum: 1900, maximum: 2100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional({
    minimum: 1900,
    maximum: 2100,
    description: 'Earliest model year, inclusive',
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
    description: 'Latest model year, inclusive',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  yearTo?: number;

  @ApiPropertyOptional({
    enum: ['alphabetical', 'relevance'],
    description:
      'Alphabetical by default. Relevance is only meaningful with a query, and is ignored without one.',
  })
  @IsOptional()
  @IsIn(['alphabetical', 'relevance'])
  sort?: 'alphabetical' | 'relevance';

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
