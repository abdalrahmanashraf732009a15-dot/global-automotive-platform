/**
 * The vocabularies the v2 tables store as text with a CHECK constraint.
 * They are plain string unions, not PostgreSQL enums, so a new value is a
 * migration on one table instead of a type every table depends on.
 */

/** brands, models, variants, model_assets_3d: how far a record's sources have been checked. */
export type VerificationStatus = 'unknown' | 'possible' | 'verified';

/** fitments: three levels, and "unknown" is a lawful level rather than a gap. */
export type FitmentStatus = 'verified' | 'possible' | 'unknown';

export type ImageOwnerType = 'variant' | 'part' | 'service_center' | 'brand';

/** An image is shown only when a licence allows it; withheld is a decision, not a gap. */
export type ImageDisplayStatus = 'not_displayed' | 'displayed' | 'withheld';

export type ContactRequestType = 'contact_us' | 'general_inquiry' | 'report_incorrect_info';

export type ContactRequestStatus = 'new' | 'in_review' | 'replied' | 'closed';

export type UserRole = 'user' | 'editor' | 'reviewer' | 'admin';

/** v1's account_status enum, unchanged: users.status keeps this type. */
export type AccountStatus = 'active' | 'deleted' | 'pending' | 'suspended';
