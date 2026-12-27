import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * What a visitor may see about a part.
 *
 * Two rules decide this list. Publication is `products.status = 'published'` and
 * nothing else: verification is a separate column with its own meaning, so it is
 * carried here as its own field instead of being folded into publication. The
 * source is carried as its name only — a document's title tells a reader where
 * the row came from without publishing a link or the day it was read.
 */
export class PartSummary {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'ATE-03.0137-0150.2' }) sku!: string;
  @ApiProperty() name!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() brandName!: string;
  @ApiProperty() brandSlug!: string;
  @ApiProperty() categoryName!: string;
  @ApiProperty() categoryCode!: string;
  @ApiProperty({
    example: 'unverified',
    description:
      "The row's verification state. It is not the publication state: a published row can be unverified, and the page says so in its own words.",
  })
  verificationStatus!: string;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'The name of the document the row was read from. Never its URL.',
  })
  sourceName!: string | null;
  @ApiProperty({
    enum: ['shown', 'blocked', 'missing'],
    description:
      'Whether the source may be shown, is recorded but withheld by the allowlist, or is not recorded at all. Blocked and missing are different facts and the page says which.',
  })
  sourceState!: 'shown' | 'blocked' | 'missing';
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'The URL the row was read from. Null unless sourceState is "shown": a link identifies a source as surely as its name.',
  })
  sourceUrl!: string | null;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'The day the row was read, ISO 8601. Null unless sourceState is "shown".',
  })
  sourceFetchedAt!: string | null;
  @ApiProperty({
    description: 'Whether a published image exists. False means the page draws a placeholder.',
  })
  hasImage!: boolean;
}

export class PartDetail extends PartSummary {
  @ApiPropertyOptional({ type: String, nullable: true }) description!: string | null;
}

export class PartList {
  @ApiProperty({ type: [PartSummary] }) items!: PartSummary[];
  @ApiProperty() total!: number;
  @ApiProperty() take!: number;
  @ApiProperty() skip!: number;
}

export class PartBrandOption {
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ description: 'How many published parts carry this brand.' }) parts!: number;
}

export class PartCategoryOption {
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ description: 'How many published parts sit in this category.' }) parts!: number;
}
