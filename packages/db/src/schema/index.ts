/**
 * The sixteen v2 tables, as TypeScript row types. Each file names the table it
 * mirrors; two of them (user_favorites, model_assets_3d) carry a different table
 * name than the order's because v1 already owns the name they asked for.
 *
 * Timestamps are Date (node-postgres parses timestamptz), numeric columns are
 * string (numeric keeps its digits), jsonb is `unknown` until a caller narrows it.
 */
export type { Brand } from './brand.js';
export type { Model } from './model.js';
export type { Variant } from './variant.js';
export type { Specification } from './specification.js';
export type { Part } from './part.js';
export type { PartNumber } from './part-number.js';
export type { Fitment } from './fitment.js';
export type { ServiceCenter } from './service-center.js';
export type { User } from './user.js';
export type { UserFavorite } from './favorite.js';
export type { SavedSearch } from './saved-search.js';
export type { Design3D } from './design-3d.js';
export type { ModelAsset3D } from './asset-3d.js';
export type { Image } from './image.js';
export type { ContactRequest } from './contact-request.js';
export type { Source } from './source.js';
export type {
  AccountStatus,
  ContactRequestStatus,
  ContactRequestType,
  FitmentStatus,
  ImageDisplayStatus,
  ImageOwnerType,
  UserRole,
  VerificationStatus,
} from './verification.js';
