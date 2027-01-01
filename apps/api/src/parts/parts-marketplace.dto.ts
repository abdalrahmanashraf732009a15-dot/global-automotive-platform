import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
/** Optional identity text: blank means absent, never a stored empty fact
 *  on the shared part definition. */
const trimOptional = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

export class FitmentDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  carBrand!: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  carModel!: string;
  @IsOptional() @IsInt() @Min(1950) @Max(2100) yearFrom?: number;
  @IsOptional() @IsInt() @Min(1950) @Max(2100) yearTo?: number;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(120) generation?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(160) engine?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(160) trim?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(120) mountingPosition?: string;
  @IsOptional() @IsBoolean() isExclusion?: boolean;
  /** Evidence the reviewer can inspect before raising this exact claim
   *  (including an exclusion) out of «غير مراجع». Dealer-written, never
   *  self-approving: absence keeps the claim unreviewed. */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  sourceNote?: string;
}

export class PhotoDto {
  @IsIn(['full', 'label', 'mounting', 'defect', 'other']) kind!:
    'full' | 'label' | 'mounting' | 'defect' | 'other';
  @IsString() @MaxLength(1000) url!: string;
}

/** Dealer submission: basic filters + exact identity fields + separate sale data. */
export class CreateOfferDto {
  // Basic classification
  @Transform(trimString) @IsString() @MinLength(1) @MaxLength(60) partTypeCode!: string;
  // Exact identity, each in its own field
  @Transform(trimString) @IsString() @MinLength(1) @MaxLength(200) marketName!: string;
  @Transform(trimString) @IsString() @MinLength(1) @MaxLength(160) manufacturer!: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(160) partModel?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(120) manufacturerNumber?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(120) oemNumber?: string;
  @Transform(({ value }) =>
    Array.isArray(value)
      ? [
          ...new Map(
            value
              .map((n: unknown) => (typeof n === 'string' ? n.trim() : n))
              .filter((n: unknown) => n !== '')
              .map((n: unknown) => [
                String(n)
                  .toUpperCase()
                  .replace(/[^A-Z0-9]/g, ''),
                n,
              ]),
          ).values(),
        ]
      : value,
  )
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  alternateNumbers?: string[];
  @IsOptional() @IsBoolean() noVisibleNumber?: boolean;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(80) countryOfOrigin?: string;
  @IsOptional() @IsInt() @Min(1950) @Max(2100) manufactureYear?: number;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(4000) otherFitments?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(4000) notes?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(8000) description?: string;
  /** 3-6 guided fields for the type; values are choose-or-write. */
  @IsOptional() @IsObject() guidedFields?: Record<string, string>;
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => FitmentDto)
  fitments!: FitmentDto[];
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => PhotoDto)
  photos!: PhotoDto[];
  // Sale data, separate from the definition. No payment/commission this phase.
  @IsIn(['new', 'used']) condition!: 'new' | 'used';
  @IsOptional() @IsInt() @Min(1) @Max(100000) quantity?: number;
  /* numeric(12,2) in the database: above this the insert overflows as a
     500 instead of a validation refusal. */
  @IsNumber() @Min(0.01) @Max(9_999_999_999.99) priceAmount!: number;
  /* Egypt is the one published market; a second currency would make the
     price ranking compare unlike amounts with no conversion behind it. */
  @IsOptional() @IsIn(['EGP']) currencyCode?: string;
  @Transform(trimString) @IsString() @MinLength(1) @MaxLength(120) city!: string;
  @IsOptional() @IsBoolean() pickupAvailable?: boolean;
  @IsOptional() @IsBoolean() deliveryAvailable?: boolean;
  @IsOptional() @IsString() @MaxLength(500) deliveryNote?: string;
  @IsOptional() @IsString() @MaxLength(200) warranty?: string;
  @Transform(trimString) @IsString() @MinLength(1) @MaxLength(60) contactPhone!: string;
  @IsOptional() @IsString() @MaxLength(60) contactWhatsapp?: string;
  /** true = save as draft only; default submits straight into review. */
  @IsOptional() @IsBoolean() saveAsDraft?: boolean;
}

export class SearchOffersDto {
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(200) q?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(60) type?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(120) carBrand?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(160) carModel?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1950) @Max(2100) year?: number;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(160) engine?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(160) trim?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(120) mountingPosition?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(120) city?: string;
  @IsOptional() @IsIn(['new', 'used']) condition?: 'new' | 'used';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) skip?: number;
}

export class ReviewOfferDto {
  @IsIn(['approve', 'reject', 'suspend']) action!: 'approve' | 'reject' | 'suspend';
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
  /** Reviewer confirms the OEM number against the part: raises trust to `oem`. */
  @IsOptional() @IsBoolean() oemChecked?: boolean;
  /** Reviewer verified every external photo link before display: required
   *  to approve an offer carrying external (non-uploaded) photo URLs while
   *  part-photo upload is closed in production. */
  @IsOptional() @IsBoolean() externalPhotosChecked?: boolean;
  /** Exact source-documented dealer-claim fitments the reviewer checked.
   *  Only these IDs may leave «غير مراجع»; every unselected claim stays
   *  unreviewed even when the offer itself is approved. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  reviewedFitmentIds?: string[];
  /** Subset of reviewedFitmentIds whose OEM compatibility was separately
   *  checked. Requires oemChecked and a stored OEM number; all other
   *  selected fitments rise only to reviewed. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  oemFitmentIds?: string[];
}

export class DealerProfileDto {
  @Transform(trimString) @IsString() @MinLength(1) @MaxLength(160) displayName!: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(120) city?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(500) address?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(60) phone?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(60) whatsapp?: string;
  @Transform(trimOptional) @IsOptional() @IsString() @MaxLength(2000) description?: string;
}

export class ReviewDealerDto {
  @IsIn(['approve', 'suspend', 'reinstate']) action!: 'approve' | 'suspend' | 'reinstate';
}

/** Admin queue filters: offer state (default the in-review queue) and the
 *  explicit compatibility trust (oem / reviewed / dealer_claim). */
export class ReviewQueueQueryDto {
  @IsOptional()
  @IsIn(['draft', 'in_review', 'published', 'sold', 'suspended', 'expired', 'all'])
  status?: 'draft' | 'in_review' | 'published' | 'sold' | 'suspended' | 'expired' | 'all';
  @IsOptional() @IsIn(['oem', 'reviewed', 'dealer_claim']) trust?:
    'oem' | 'reviewed' | 'dealer_claim';
}
