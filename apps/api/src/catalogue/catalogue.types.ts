import { ApiProperty } from '@nestjs/swagger';

/** One brand, exactly as the catalogue stores it. */
export class FacetMake {
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
}

/** One model, with the brand it belongs to: a model slug is unique inside its
 *  brand since migration 0046, so the pair is the identity. */
export class FacetModel {
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
  @ApiProperty() makeSlug!: string;
  @ApiProperty() makeName!: string;
}

/** The values the catalogue page's controls offer.
 *
 *  Every list is read from the records and returned **as written**: no folding, no
 *  lowercasing, no merging, no translation, no cleaning and no truncation. Two
 *  spellings of the same thing are two options, because the page offers what the
 *  catalogue holds and the filter matches what the page sends. The 50-value limit
 *  belongs to the request, not to this answer. */
export class CatalogueFacets {
  @ApiProperty({ type: FacetMake, isArray: true }) makes!: FacetMake[];
  @ApiProperty({ type: FacetModel, isArray: true }) models!: FacetModel[];
  @ApiProperty({ type: [Number] }) years!: number[];
  @ApiProperty({ type: [String] }) bodies!: string[];
  @ApiProperty({ type: [String] }) fuels!: string[];
  @ApiProperty({ type: [String] }) transmissions!: string[];
  @ApiProperty({ type: [String] }) drivetrains!: string[];
  @ApiProperty({ type: [Number] }) seats!: number[];
  @ApiProperty({ type: [Number] }) doors!: number[];
}
