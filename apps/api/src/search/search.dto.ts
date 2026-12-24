import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

/** The four scopes the route accepts. */
export const SEARCH_SCOPES = ['all', 'vehicles', 'models', 'brands'] as const;
export type SearchScope = (typeof SEARCH_SCOPES)[number];

/** The four kinds of row a search can return. */
export const SEARCH_KINDS = ['brand', 'model', 'vehicle', 'part'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export class SearchQueryDto {
  @ApiProperty({
    description:
      'What the visitor typed, Arabic or Latin, in any dialect spelling the dictionary knows',
    example: 'بي ام دبليو',
    maxLength: 120,
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  q!: string;

  @ApiPropertyOptional({
    enum: SEARCH_SCOPES,
    default: 'all',
    description: 'Narrow the answer to one kind of row. "all" searches every kind.',
  })
  @IsOptional()
  @IsIn(SEARCH_SCOPES)
  scope: SearchScope = 'all';

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  take: number = 20;
}

export class SearchHit {
  @ApiProperty({ enum: SEARCH_KINDS, description: 'Which catalogue table the row comes from' })
  kind!: SearchKind;

  @ApiProperty({ format: 'uuid', description: 'The row id in that table' })
  id!: string;

  @ApiProperty({ example: 'Toyota', description: 'What the result is called' })
  title!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The make for a model, the year and trim for a vehicle, the category for a part',
  })
  subtitle!: string | null;

  @ApiProperty({ type: String, nullable: true, description: 'URL slug, when the row has one' })
  slug!: string | null;

  @ApiProperty({
    example: 0.95,
    description:
      'Match strength from 0 to 1: 1 is an exact match, 0.95 a prefix, 0.9 a word prefix, 0.85 a substring, below that the trigram similarity that catches a misspelling',
  })
  score!: number;
}

export class SearchResult {
  @ApiProperty({ example: 'بي ام دبليو', description: 'The query as it arrived' })
  query!: string;

  @ApiProperty({
    example: 'بي ام دبليو',
    description: 'The query after folding (see ArabicNormalizer)',
  })
  normalized!: string;

  @ApiProperty({
    type: [String],
    example: ['bmw', 'بي ام دبليو'],
    description: 'The terms actually searched, after synonym expansion',
  })
  terms!: string[];

  @ApiProperty({
    type: [String],
    example: [],
    description:
      'Category words the query carried: "vehicle" for a bare "سيارة", "part" for "قطع غيار"',
  })
  concepts!: string[];

  @ApiProperty({ enum: SEARCH_SCOPES })
  scope!: SearchScope;

  @ApiProperty({ example: 1, description: 'How many rows match in total, not just on this page' })
  total!: number;

  @ApiProperty({ example: 4, description: 'Milliseconds the database call took' })
  tookMs!: number;

  @ApiProperty({ type: [SearchHit] })
  items!: SearchHit[];
}
