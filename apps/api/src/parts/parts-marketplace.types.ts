import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Response shapes for the parts marketplace, exactly as the service returns
 * them: raw database rows keep their snake_case column names, numeric columns
 * arrive as strings (that is how pg sends numeric and int8), and timestamps
 * are ISO strings. These classes exist so the published contract describes
 * every answer; the contract suite validates real bodies against them.
 */

export class GuidedField {
  @ApiProperty() key!: string;
  @ApiProperty() labelAr!: string;
  @ApiProperty() labelEn!: string;
  @ApiProperty({ type: [String] }) suggestions!: string[];
  @ApiPropertyOptional() mounting?: boolean;
}

export class PartTypeInfo {
  @ApiProperty() code!: string;
  @ApiProperty() nameAr!: string;
  @ApiProperty() nameEn!: string;
  @ApiProperty({ type: [String] }) synonyms!: string[];
  @ApiProperty({ type: GuidedField, isArray: true }) guidedFields!: GuidedField[];
}

export class PartTypeSummary {
  @ApiProperty() code!: string;
  @ApiProperty() nameAr!: string;
  @ApiProperty() nameEn!: string;
  @ApiProperty({ type: GuidedField, isArray: true }) guidedFields!: GuidedField[];
}

export class OfferSuggestions {
  @ApiProperty({ type: [String] }) manufacturers!: string[];
  @ApiProperty({ type: [String] }) marketNames!: string[];
  @ApiProperty({ type: [String] }) cities!: string[];
  @ApiProperty({ type: PartTypeSummary, isArray: true }) types!: PartTypeSummary[];
}

export class ExpandedQuery {
  @ApiProperty({ type: [String] }) typeCodes!: string[];
  @ApiProperty({ type: [String] }) terms!: string[];
  @ApiProperty() numberCandidate!: string;
  @ApiProperty({ type: [String] }) numberCandidates!: string[];
}

export class OfferSearchItem {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() condition!: string;
  @ApiProperty() quantity!: number;
  @ApiProperty() price_amount!: string;
  @ApiProperty() currency_code!: string;
  @ApiProperty() city!: string;
  @ApiProperty() pickup_available!: boolean;
  @ApiProperty() delivery_available!: boolean;
  @ApiProperty({ type: String, nullable: true }) warranty!: string | null;
  @ApiProperty() completeness!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) published_at!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) last_confirmed_at!:
    string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) expires_at!: string | null;
  @ApiProperty({ format: 'uuid' }) definition_id!: string;
  @ApiProperty() part_type_code!: string;
  @ApiProperty() market_name!: string;
  @ApiProperty() manufacturer!: string;
  @ApiProperty({ type: String, nullable: true }) part_model!: string | null;
  @ApiProperty({ type: String, nullable: true }) manufacturer_number!: string | null;
  @ApiProperty({ type: String, nullable: true }) oem_number!: string | null;
  @ApiProperty() no_visible_number!: boolean;
  @ApiProperty() dealer_slug!: string;
  @ApiProperty() dealer_name!: string;
  @ApiProperty() exact_number_match!: boolean;
  @ApiProperty() trust_rank!: number;
  @ApiProperty() photo_count!: string;
  @ApiProperty() total_count!: string;
  @ApiProperty() trustLevel!: string;
  /** Dealer-claim fitments on the same definition. trustLevel is the
   *  strongest reviewed fitment only; this count keeps the badge from
   *  implying every claimed fitment is confirmed. */
  @ApiProperty() unreviewed_fitment_count!: string;
}

export class OfferSearchResult {
  @ApiProperty({ type: OfferSearchItem, isArray: true }) items!: OfferSearchItem[];
  @ApiProperty() total!: number;
  @ApiProperty() take!: number;
  @ApiProperty() skip!: number;
  @ApiProperty({ type: ExpandedQuery }) expandedQuery!: ExpandedQuery;
}

export class OfferPhoto {
  @ApiProperty() kind!: string;
  @ApiProperty() url!: string;
  @ApiProperty() sort_order!: number;
}

export class OfferPhotoRef {
  @ApiProperty() kind!: string;
  @ApiProperty() url!: string;
}

export class OfferFitment {
  @ApiProperty() car_brand!: string;
  @ApiProperty() car_model!: string;
  @ApiProperty({ type: Number, nullable: true }) year_from!: number | null;
  @ApiProperty({ type: Number, nullable: true }) year_to!: number | null;
  @ApiProperty({ type: String, nullable: true }) generation!: string | null;
  @ApiProperty({ type: String, nullable: true }) engine!: string | null;
  @ApiProperty({ type: String, nullable: true }) trim!: string | null;
  @ApiProperty({ type: String, nullable: true }) mounting_position!: string | null;
  @ApiProperty() is_exclusion!: boolean;
  @ApiProperty() trust_level!: string;
  /** Admin detail only: the documented source a reviewer must inspect
   *  before a dealer claim can be raised to reviewed/OEM. */
  @ApiPropertyOptional({ type: String, nullable: true }) source_note?: string | null;
  /** Admin detail only: who wrote the claim and who wrote its source note. */
  @ApiPropertyOptional({ format: 'uuid' }) id?: string;
  @ApiPropertyOptional({ type: String, nullable: true, format: 'uuid' })
  created_by_user_id?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, format: 'uuid' })
  source_note_by_user_id?: string | null;
}

/** The full offer row joined with its definition and dealer, as the admin detail returns it. */
export class AdminOfferDetailRow {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) definition_id!: string;
  @ApiProperty({ format: 'uuid' }) seller_id!: string;
  @ApiProperty() condition!: string;
  @ApiProperty() quantity!: number;
  @ApiProperty() price_amount!: string;
  @ApiProperty() currency_code!: string;
  @ApiProperty() city!: string;
  @ApiProperty() pickup_available!: boolean;
  @ApiProperty() delivery_available!: boolean;
  @ApiProperty({ type: String, nullable: true }) delivery_note!: string | null;
  @ApiProperty({ type: String, nullable: true }) warranty!: string | null;
  @ApiProperty() contact_phone!: string;
  @ApiProperty({ type: String, nullable: true }) contact_whatsapp!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty() completeness!: number;
  @ApiProperty() stricter_review!: boolean;
  @ApiProperty({ type: String, nullable: true }) review_note!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) reviewed_by!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) reviewed_at!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) published_at!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) last_confirmed_at!:
    string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) expires_at!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) sold_at!: string | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiProperty({ format: 'date-time' }) updated_at!: string;
  @ApiProperty() spam_score!: number;
  @ApiProperty({ type: [String] }) spam_reasons!: string[];
  @ApiProperty() part_type_code!: string;
  @ApiProperty() market_name!: string;
  @ApiProperty() manufacturer!: string;
  @ApiProperty({ type: String, nullable: true }) part_model!: string | null;
  @ApiProperty({ type: String, nullable: true }) manufacturer_number!: string | null;
  @ApiProperty({ type: String, nullable: true }) oem_number!: string | null;
  @ApiProperty({ type: [String] }) alternate_numbers!: string[];
  @ApiProperty({ type: String, nullable: true }) country_of_origin!: string | null;
  @ApiProperty({ type: Number, nullable: true }) manufacture_year!: number | null;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ type: String, nullable: true }) other_fitments!: string | null;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } })
  guided_fields!: Record<string, string>;
  @ApiProperty() no_visible_number!: boolean;
  @ApiProperty() fingerprint!: string;
  @ApiPropertyOptional({ format: 'uuid' }) dealer_id?: string;
  @ApiProperty() dealer_slug!: string;
  @ApiProperty() dealer_name!: string;
  @ApiPropertyOptional() dealer_status?: string;
  @ApiProperty({ type: String, nullable: true }) dealer_city!: string | null;
  @ApiProperty({ type: String, nullable: true }) dealer_phone!: string | null;
  @ApiProperty({ type: String, nullable: true }) dealer_whatsapp!: string | null;
}

/** The public offer row: no seller id, review or spam internals ever leave
 *  through the buyer detail. */
export class PublicOfferDetailRow {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) definition_id!: string;
  @ApiProperty() condition!: string;
  @ApiProperty() quantity!: number;
  @ApiProperty() price_amount!: string;
  @ApiProperty() currency_code!: string;
  @ApiProperty() city!: string;
  @ApiProperty() pickup_available!: boolean;
  @ApiProperty() delivery_available!: boolean;
  @ApiProperty({ type: String, nullable: true }) delivery_note!: string | null;
  @ApiProperty({ type: String, nullable: true }) warranty!: string | null;
  @ApiProperty() contact_phone!: string;
  @ApiProperty({ type: String, nullable: true }) contact_whatsapp!: string | null;
  @ApiProperty() completeness!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) published_at!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) last_confirmed_at!:
    string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) expires_at!: string | null;
  @ApiProperty() part_type_code!: string;
  @ApiProperty() market_name!: string;
  @ApiProperty() manufacturer!: string;
  @ApiProperty({ type: String, nullable: true }) part_model!: string | null;
  @ApiProperty({ type: String, nullable: true }) manufacturer_number!: string | null;
  @ApiProperty({ type: String, nullable: true }) oem_number!: string | null;
  @ApiProperty({ type: [String] }) alternate_numbers!: string[];
  @ApiProperty({ type: String, nullable: true }) country_of_origin!: string | null;
  @ApiProperty({ type: Number, nullable: true }) manufacture_year!: number | null;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ type: String, nullable: true }) other_fitments!: string | null;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } })
  guided_fields!: Record<string, string>;
  @ApiProperty() no_visible_number!: boolean;
  @ApiProperty() fingerprint!: string;
  @ApiProperty() dealer_slug!: string;
  @ApiProperty() dealer_name!: string;
  @ApiProperty({ type: String, nullable: true }) dealer_city!: string | null;
  @ApiProperty({ type: String, nullable: true }) dealer_phone!: string | null;
  @ApiProperty({ type: String, nullable: true }) dealer_whatsapp!: string | null;
}

export class SiblingOffer {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() condition!: string;
  @ApiProperty() price_amount!: string;
  @ApiProperty() currency_code!: string;
  @ApiProperty() city!: string;
  @ApiProperty() completeness!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) expires_at!: string | null;
  @ApiProperty() dealer_slug!: string;
  @ApiProperty() dealer_name!: string;
  @ApiProperty() trust_rank!: number;
  @ApiProperty() trustLevel!: string;
  @ApiProperty() unreviewed_fitment_count!: string;
  @ApiProperty({ type: String, nullable: true }) photo_url!: string | null;
}

export class OfferDetail {
  @ApiProperty({ type: PublicOfferDetailRow }) offer!: PublicOfferDetailRow;
  @ApiProperty({ type: OfferFitment, isArray: true }) fitments!: OfferFitment[];
  /** Unreviewed («غير مراجع») claims on the definition: counted, never
   *  presented as confirmed compatibility for a named car. */
  @ApiProperty() unreviewedFitmentCount!: number;
  @ApiProperty({ type: OfferPhoto, isArray: true }) photos!: OfferPhoto[];
  @ApiProperty({ type: SiblingOffer, isArray: true })
  otherOffersForSamePart!: SiblingOffer[];
}

export class AdminOfferDetail {
  @ApiProperty({ type: AdminOfferDetailRow }) offer!: AdminOfferDetailRow;
  @ApiProperty({ type: OfferFitment, isArray: true }) fitments!: OfferFitment[];
  @ApiProperty({ type: OfferPhoto, isArray: true }) photos!: OfferPhoto[];
}

export class DealerPageInfo {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() display_name!: string;
  @ApiProperty({ type: String, nullable: true }) city!: string | null;
  @ApiProperty({ type: String, nullable: true }) address!: string | null;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ type: String, nullable: true }) whatsapp!: string | null;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}

export class DealerPageOffer {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() condition!: string;
  @ApiProperty() price_amount!: string;
  @ApiProperty() currency_code!: string;
  @ApiProperty() city!: string;
  @ApiProperty() completeness!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) expires_at!: string | null;
  @ApiProperty() part_type_code!: string;
  @ApiProperty() market_name!: string;
  @ApiProperty() manufacturer!: string;
  @ApiProperty({ type: String, nullable: true }) part_model!: string | null;
  @ApiProperty({ type: String, nullable: true }) manufacturer_number!: string | null;
  @ApiProperty({ type: String, nullable: true }) oem_number!: string | null;
  @ApiProperty() trustLevel!: string;
  @ApiProperty() unreviewed_fitment_count!: string;
  @ApiProperty({ type: String, nullable: true }) photo_url!: string | null;
}

export class DealerPage {
  @ApiProperty({ type: DealerPageInfo }) dealer!: DealerPageInfo;
  @ApiProperty({ type: DealerPageOffer, isArray: true }) offers!: DealerPageOffer[];
  @ApiProperty() offerCount!: number;
}

export class DealerProfile {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() display_name!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ type: String, nullable: true }) city!: string | null;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ type: String, nullable: true }) whatsapp!: string | null;
}

export class MyOffer {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() status!: string;
  @ApiProperty() condition!: string;
  @ApiProperty() price_amount!: string;
  @ApiProperty() currency_code!: string;
  @ApiProperty() city!: string;
  @ApiProperty() completeness!: number;
  @ApiProperty() stricter_review!: boolean;
  @ApiProperty({ type: String, nullable: true }) review_note!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) published_at!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) last_confirmed_at!:
    string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) expires_at!: string | null;
  @ApiProperty() part_type_code!: string;
  @ApiProperty() market_name!: string;
  @ApiProperty() manufacturer!: string;
  @ApiProperty({ type: String, nullable: true }) part_model!: string | null;
  @ApiProperty({ type: String, nullable: true }) manufacturer_number!: string | null;
  @ApiProperty({ type: String, nullable: true }) oem_number!: string | null;
  @ApiProperty({ type: [String] }) alternate_numbers!: string[];
  @ApiProperty({ type: String, nullable: true }) part_type_name_ar!: string | null;
  @ApiProperty({ type: String, nullable: true }) part_type_name_en!: string | null;
  @ApiProperty({ type: OfferPhotoRef, isArray: true }) photos!: OfferPhotoRef[];
}

export class CreatedOffer {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() status!: string;
  @ApiProperty() completeness!: number;
  @ApiProperty() stricter_review!: boolean;
  @ApiProperty({ format: 'uuid' }) definitionId!: string;
  @ApiProperty() fingerprint!: string;
  @ApiProperty() linkedToExistingDefinition!: boolean;
  @ApiProperty() heldForReview!: boolean;
  @ApiProperty({ type: [String] }) spamReasons!: string[];
}

export class SubmittedOffer {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() status!: string;
  @ApiProperty() stricter_review!: boolean;
  @ApiProperty() heldForReview!: boolean;
  @ApiProperty({ type: [String] }) spamReasons!: string[];
}

/** Confirming answers the restarted clock, or a note when an expired offer went back to review. */
export class ConfirmedOffer {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() status!: string;
  @ApiPropertyOptional({ format: 'date-time' }) last_confirmed_at?: string;
  @ApiPropertyOptional({ format: 'date-time' }) expires_at?: string;
  @ApiPropertyOptional() note?: string;
}

export class SoldOffer {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ format: 'date-time' }) sold_at!: string;
}

export class ReviewQueueItem {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() status!: string;
  @ApiProperty() condition!: string;
  @ApiProperty() quantity!: number;
  @ApiProperty() price_amount!: string;
  @ApiProperty() currency_code!: string;
  @ApiProperty() city!: string;
  @ApiProperty() completeness!: number;
  @ApiProperty() stricter_review!: boolean;
  @ApiProperty() spam_score!: number;
  @ApiProperty({ type: [String] }) spam_reasons!: string[];
  @ApiProperty({ type: String, nullable: true }) review_note!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) reviewed_at!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) published_at!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) expires_at!: string | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiProperty({ format: 'uuid' }) definition_id!: string;
  @ApiProperty() part_type_code!: string;
  @ApiProperty() market_name!: string;
  @ApiProperty() manufacturer!: string;
  @ApiProperty({ type: String, nullable: true }) part_model!: string | null;
  @ApiProperty({ type: String, nullable: true }) manufacturer_number!: string | null;
  @ApiProperty({ type: String, nullable: true }) oem_number!: string | null;
  @ApiProperty() no_visible_number!: boolean;
  @ApiProperty({ format: 'uuid' }) dealer_id!: string;
  @ApiProperty() dealer_slug!: string;
  @ApiProperty() dealer_name!: string;
  @ApiProperty() dealer_status!: string;
  @ApiProperty() trust_rank!: number;
  @ApiProperty() photo_count!: string;
  @ApiProperty({ type: OfferPhotoRef, isArray: true }) photos!: OfferPhotoRef[];
  @ApiProperty() trustLevel!: string;
  @ApiProperty() unreviewed_fitment_count!: string;
  @ApiProperty() documented_unreviewed_fitment_count!: string;
}

export class OfferAuditEntry {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) actor_user_id!: string | null;
  @ApiProperty() action!: string;
  @ApiProperty({ type: 'object', additionalProperties: true, nullable: true })
  changes!: Record<string, unknown> | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
}

/** Approving answers the published window; rejecting or suspending answers the note. */
export class ReviewedOffer {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() status!: string;
  @ApiPropertyOptional({ format: 'date-time' }) published_at?: string;
  @ApiPropertyOptional({ format: 'date-time' }) expires_at?: string;
  @ApiPropertyOptional({ type: String, nullable: true }) review_note?: string | null;
}

export class DealerQueueItem {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() display_name!: string;
  @ApiProperty({ type: String, nullable: true }) city!: string | null;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({ type: String, nullable: true }) whatsapp!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: String, nullable: true }) address!: string | null;
  @ApiProperty({ format: 'date-time' }) created_at!: string;
  @ApiProperty({ type: String, nullable: true }) active_penalty_level!: string | null;
}

export class ReviewedDealer {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() display_name!: string;
  @ApiProperty() status!: string;
}

export class ExpiredOffers {
  @ApiProperty() expired!: number;
}
