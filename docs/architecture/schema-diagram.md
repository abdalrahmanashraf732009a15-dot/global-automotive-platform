# Schema diagram — tables and relations

> **Stale — read with the register.** The diagrams below were generated
> after migrations `0001`–`0012` (65 tables, 132 foreign keys) and have
> not been regenerated since; the chain now runs to `0065`
> ([migration register](../migrations-numbering.md)). Measured on
> 2026-12-31 by applying all 50 migration files to PGlite (WASM Postgres,
> no seed): **92 tables and 190 foreign keys** in `public`. Regenerating
> the diagrams from a real PostgreSQL 16 remains an open schema item;
> until then these diagrams describe the `0012` schema only.

Generated from the same migrated database as [the data dictionary](data-dictionary.md):
PostgreSQL 16.16, migrations `0001`–`0012`, no seed. **65 tables, 132 foreign keys**, plus one
private table in `vdv_internal` that has no foreign key and is left out of the diagrams.

The diagrams are grouped by the part of the product a table serves. A table appears once,
in the group that owns it, so a relationship that crosses groups (a `vehicle_configurations`
row cited by `compatibility_records`, for example) shows up in the group of the table that
holds the foreign key, and the arrow points at a table drawn in another diagram. Read the
groups together, not one at a time; the dictionary holds the complete per-table list.

Cardinality is read from the constraint, not assumed: `||--o{` when the foreign-key columns
are not unique on their own, `||--o|` when they are (a unique constraint or unique index on
exactly those columns). Every relation is `ON DELETE` / `ON UPDATE` as the dictionary says;
no foreign key in this schema cascades, so a delete that would orphan a row is refused.

## The groups

| Group                       | Tables | Foreign keys held |
| --------------------------- | -----: | ----------------: |
| Catalogue core              |     19 |                28 |
| Verification and provenance |      4 |                 4 |
| Media and 3D                |      5 |                14 |
| Customization and fitment   |      4 |                11 |
| Commerce                    |     14 |                33 |
| Accounts and sessions       |      6 |                 8 |
| Builds and community        |     13 |                34 |
| **Total**                   | **65** |           **132** |

## Catalogue core

```mermaid
erDiagram
  media_assets ||--o{ manufacturers : "logo_asset_id"
  media_assets ||--o{ brands : "logo_asset_id"
  manufacturers ||--o{ brands : "manufacturer_id"
  brands ||--o{ vehicle_models : "brand_id"
  vehicle_models ||--o{ generations : "model_id"
  generations ||--o{ production_years : "generation_id"
  markets ||--o{ production_years : "market_id"
  production_years ||--o{ trims : "production_year_id"
  content_levels ||--o{ vehicle_configurations : "content_level"
  drivetrains ||--o{ vehicle_configurations : "drivetrain_id"
  engine_configurations ||--o{ vehicle_configurations : "engine_configuration_id"
  data_sources ||--o{ vehicle_configurations : "source_id"
  transmissions ||--o{ vehicle_configurations : "transmission_id"
  trims ||--o| vehicle_configurations : "trim_id"
  users ||--o{ vehicle_configurations : "verified_by"
  manufacturers ||--o{ engines : "manufacturer_id"
  engines ||--o{ engine_configurations : "engine_id"
  data_sources ||--o{ engine_configurations : "source_id"
  users ||--o{ engine_configurations : "verified_by"
  data_sources ||--o{ dimensions : "source_id"
  vehicle_configurations ||--o| dimensions : "vehicle_configuration_id"
  users ||--o{ dimensions : "verified_by"
  specification_definitions ||--o{ vehicle_specifications : "definition_id"
  data_sources ||--o{ vehicle_specifications : "source_id"
  vehicle_configurations ||--o{ vehicle_specifications : "vehicle_configuration_id"
  users ||--o{ vehicle_specifications : "verified_by"
  locales ||--o{ translations : "locale_code"
  vehicle_3d_models ||--o{ camera_presets : "vehicle_3d_model_id"
```

Foreign keys held by this group:

- `brands` (logo_asset_id) → `media_assets` (id) — `brands_logo_asset_id_fkey`
- `brands` (manufacturer_id) → `manufacturers` (id) — `brands_manufacturer_id_fkey`
- `camera_presets` (vehicle_3d_model_id) → `vehicle_3d_models` (id) — `camera_presets_vehicle_3d_model_id_fkey`
- `dimensions` (source_id) → `data_sources` (id) — `dimensions_source_id_fkey`
- `dimensions` (vehicle_configuration_id) → `vehicle_configurations` (id) — `dimensions_vehicle_configuration_id_fkey`
- `dimensions` (verified_by) → `users` (id) — `dimensions_verified_by_fkey`
- `engine_configurations` (engine_id) → `engines` (id) — `engine_configurations_engine_id_fkey`
- `engine_configurations` (source_id) → `data_sources` (id) — `engine_configurations_source_id_fkey`
- `engine_configurations` (verified_by) → `users` (id) — `engine_configurations_verified_by_fkey`
- `engines` (manufacturer_id) → `manufacturers` (id) — `engines_manufacturer_id_fkey`
- `generations` (model_id) → `vehicle_models` (id) — `generations_model_id_fkey`
- `manufacturers` (logo_asset_id) → `media_assets` (id) — `manufacturers_logo_asset_id_fkey`
- `production_years` (generation_id) → `generations` (id) — `production_years_generation_id_fkey`
- `production_years` (market_id) → `markets` (id) — `production_years_market_id_fkey`
- `translations` (locale_code) → `locales` (code) — `translations_locale_code_fkey`
- `trims` (production_year_id) → `production_years` (id) — `trims_production_year_id_fkey`
- `vehicle_configurations` (content_level) → `content_levels` (level) — `vehicle_configurations_content_level_fkey`
- `vehicle_configurations` (drivetrain_id) → `drivetrains` (id) — `vehicle_configurations_drivetrain_id_fkey`
- `vehicle_configurations` (engine_configuration_id) → `engine_configurations` (id) — `vehicle_configurations_engine_configuration_id_fkey`
- `vehicle_configurations` (source_id) → `data_sources` (id) — `vehicle_configurations_source_id_fkey`
- `vehicle_configurations` (transmission_id) → `transmissions` (id) — `vehicle_configurations_transmission_id_fkey`
- `vehicle_configurations` (trim_id) → `trims` (id) — `vehicle_configurations_trim_id_fkey`
- `vehicle_configurations` (verified_by) → `users` (id) — `vehicle_configurations_verified_by_fkey`
- `vehicle_models` (brand_id) → `brands` (id) — `vehicle_models_brand_id_fkey`
- `vehicle_specifications` (definition_id) → `specification_definitions` (id) — `vehicle_specifications_definition_id_fkey`
- `vehicle_specifications` (source_id) → `data_sources` (id) — `vehicle_specifications_source_id_fkey`
- `vehicle_specifications` (vehicle_configuration_id) → `vehicle_configurations` (id) — `vehicle_specifications_vehicle_configuration_id_fkey`
- `vehicle_specifications` (verified_by) → `users` (id) — `vehicle_specifications_verified_by_fkey`

## Verification and provenance

```mermaid
erDiagram
  asset_licenses ||--o{ data_sources : "license_id"
  media_assets ||--o{ asset_licenses : "evidence_media_asset_id"
  users ||--o{ asset_licenses : "verified_by"
  users ||--o{ audit_logs : "actor_user_id"
```

Foreign keys held by this group:

- `asset_licenses` (evidence_media_asset_id) → `media_assets` (id) — `asset_licenses_evidence_media_asset_id_fkey`
- `asset_licenses` (verified_by) → `users` (id) — `asset_licenses_verified_by_fkey`
- `audit_logs` (actor_user_id) → `users` (id) — `audit_logs_actor_user_id_fkey`
- `data_sources` (license_id) → `asset_licenses` (id) — `data_sources_license_id_fkey`

## Media and 3D

```mermaid
erDiagram
  asset_licenses ||--o{ media_assets : "license_id"
  users ||--o{ media_assets : "uploaded_by"
  asset_licenses ||--o{ vehicle_images : "license_id"
  media_assets ||--o{ vehicle_images : "media_asset_id"
  production_years ||--o{ vehicle_images : "production_year_id"
  trims ||--o{ vehicle_images : "trim_id"
  generations ||--o{ vehicle_3d_models : "generation_id"
  asset_licenses ||--o{ vehicle_3d_models : "license_id"
  production_years ||--o{ vehicle_3d_models : "production_year_id"
  trims ||--o{ vehicle_3d_models : "trim_id"
  asset_licenses ||--o{ assets_3d : "license_id"
  media_assets ||--o{ assets_3d : "media_asset_id"
  vehicle_3d_models ||--o{ assets_3d : "vehicle_3d_model_id"
  media_assets ||--o{ materials : "base_texture_asset_id"
```

Foreign keys held by this group:

- `assets_3d` (license_id) → `asset_licenses` (id) — `assets_3d_license_id_fkey`
- `assets_3d` (media_asset_id) → `media_assets` (id) — `assets_3d_media_asset_id_fkey`
- `assets_3d` (vehicle_3d_model_id) → `vehicle_3d_models` (id) — `assets_3d_vehicle_3d_model_id_fkey`
- `materials` (base_texture_asset_id) → `media_assets` (id) — `materials_base_texture_asset_id_fkey`
- `media_assets` (license_id) → `asset_licenses` (id) — `media_assets_license_id_fkey`
- `media_assets` (uploaded_by) → `users` (id) — `media_assets_uploaded_by_fkey`
- `vehicle_3d_models` (generation_id) → `generations` (id) — `vehicle_3d_models_generation_id_fkey`
- `vehicle_3d_models` (license_id) → `asset_licenses` (id) — `vehicle_3d_models_license_id_fkey`
- `vehicle_3d_models` (production_year_id) → `production_years` (id) — `vehicle_3d_models_production_year_id_fkey`
- `vehicle_3d_models` (trim_id) → `trims` (id) — `vehicle_3d_models_trim_id_fkey`
- `vehicle_images` (license_id) → `asset_licenses` (id) — `vehicle_images_license_id_fkey`
- `vehicle_images` (media_asset_id) → `media_assets` (id) — `vehicle_images_media_asset_id_fkey`
- `vehicle_images` (production_year_id) → `production_years` (id) — `vehicle_images_production_year_id_fkey`
- `vehicle_images` (trim_id) → `trims` (id) — `vehicle_images_trim_id_fkey`

## Customization and fitment

```mermaid
erDiagram
  customization_categories ||--o{ customization_categories : "parent_id"
  customization_categories ||--o{ vehicle_customization_slots : "category_id"
  vehicle_3d_models ||--o{ vehicle_customization_slots : "vehicle_3d_model_id"
  assets_3d ||--o{ customization_options : "asset_3d_id"
  customization_categories ||--o{ customization_options : "category_id"
  materials ||--o{ customization_options : "material_id"
  products ||--o{ customization_options : "product_id"
  customization_options ||--o{ vehicle_slot_options : "option_id"
  vehicle_customization_slots ||--o{ vehicle_slot_options : "slot_id"
  data_sources ||--o{ vehicle_slot_options : "source_id"
  users ||--o{ vehicle_slot_options : "verified_by"
```

Foreign keys held by this group:

- `customization_categories` (parent_id) → `customization_categories` (id) — `customization_categories_parent_id_fkey`
- `customization_options` (asset_3d_id) → `assets_3d` (id) — `customization_options_asset_3d_id_fkey`
- `customization_options` (category_id) → `customization_categories` (id) — `customization_options_category_id_fkey`
- `customization_options` (material_id) → `materials` (id) — `customization_options_material_id_fkey`
- `customization_options` (product_id) → `products` (id) — `customization_options_product_id_fkey`
- `vehicle_customization_slots` (category_id) → `customization_categories` (id) — `vehicle_customization_slots_category_id_fkey`
- `vehicle_customization_slots` (vehicle_3d_model_id) → `vehicle_3d_models` (id) — `vehicle_customization_slots_vehicle_3d_model_id_fkey`
- `vehicle_slot_options` (option_id) → `customization_options` (id) — `vehicle_slot_options_option_id_fkey`
- `vehicle_slot_options` (slot_id) → `vehicle_customization_slots` (id) — `vehicle_slot_options_slot_id_fkey`
- `vehicle_slot_options` (source_id) → `data_sources` (id) — `vehicle_slot_options_source_id_fkey`
- `vehicle_slot_options` (verified_by) → `users` (id) — `vehicle_slot_options_verified_by_fkey`

## Commerce

```mermaid
erDiagram
  customization_categories ||--o{ product_categories : "customization_category_id"
  product_categories ||--o{ product_categories : "parent_id"
  media_assets ||--o{ product_brands : "logo_asset_id"
  product_categories ||--o{ products : "category_id"
  product_brands ||--o{ products : "product_brand_id"
  asset_licenses ||--o{ product_images : "license_id"
  media_assets ||--o{ product_images : "media_asset_id"
  products ||--o{ product_images : "product_id"
  specification_definitions ||--o{ product_specifications : "definition_id"
  products ||--o{ product_specifications : "product_id"
  generations ||--o{ compatibility_records : "generation_id"
  products ||--o{ compatibility_records : "product_id"
  production_years ||--o{ compatibility_records : "production_year_id"
  data_sources ||--o{ compatibility_records : "source_id"
  trims ||--o{ compatibility_records : "trim_id"
  vehicle_configurations ||--o{ compatibility_records : "vehicle_configuration_id"
  users ||--o{ compatibility_records : "verified_by"
  users ||--o| sellers : "user_id"
  products ||--o{ listings : "product_id"
  sellers ||--o{ listings : "seller_id"
  users ||--o{ carts : "user_id"
  carts ||--o{ cart_items : "cart_id"
  vehicle_configurations ||--o{ cart_items : "fit_checked_for"
  listings ||--o{ cart_items : "listing_id"
  users ||--o{ orders : "user_id"
  listings ||--o{ order_items : "listing_id"
  orders ||--o{ order_items : "order_id"
  products ||--o{ order_items : "product_id"
  sellers ||--o{ order_items : "seller_id"
  orders ||--o{ payments : "order_id"
  order_items ||--o{ product_reviews : "order_item_id"
  products ||--o{ product_reviews : "product_id"
  users ||--o{ product_reviews : "user_id"
```

Foreign keys held by this group:

- `cart_items` (cart_id) → `carts` (id) — `cart_items_cart_id_fkey`
- `cart_items` (fit_checked_for) → `vehicle_configurations` (id) — `cart_items_fit_checked_for_fkey`
- `cart_items` (listing_id) → `listings` (id) — `cart_items_listing_id_fkey`
- `carts` (user_id) → `users` (id) — `carts_user_id_fkey`
- `compatibility_records` (generation_id) → `generations` (id) — `compatibility_records_generation_id_fkey`
- `compatibility_records` (product_id) → `products` (id) — `compatibility_records_product_id_fkey`
- `compatibility_records` (production_year_id) → `production_years` (id) — `compatibility_records_production_year_id_fkey`
- `compatibility_records` (source_id) → `data_sources` (id) — `compatibility_records_source_id_fkey`
- `compatibility_records` (trim_id) → `trims` (id) — `compatibility_records_trim_id_fkey`
- `compatibility_records` (vehicle_configuration_id) → `vehicle_configurations` (id) — `compatibility_records_vehicle_configuration_id_fkey`
- `compatibility_records` (verified_by) → `users` (id) — `compatibility_records_verified_by_fkey`
- `listings` (product_id) → `products` (id) — `listings_product_id_fkey`
- `listings` (seller_id) → `sellers` (id) — `listings_seller_id_fkey`
- `order_items` (listing_id) → `listings` (id) — `order_items_listing_id_fkey`
- `order_items` (order_id) → `orders` (id) — `order_items_order_id_fkey`
- `order_items` (product_id) → `products` (id) — `order_items_product_id_fkey`
- `order_items` (seller_id) → `sellers` (id) — `order_items_seller_id_fkey`
- `orders` (user_id) → `users` (id) — `orders_user_id_fkey`
- `payments` (order_id) → `orders` (id) — `payments_order_id_fkey`
- `product_brands` (logo_asset_id) → `media_assets` (id) — `product_brands_logo_asset_id_fkey`
- `product_categories` (customization_category_id) → `customization_categories` (id) — `product_categories_customization_category_id_fkey`
- `product_categories` (parent_id) → `product_categories` (id) — `product_categories_parent_id_fkey`
- `product_images` (license_id) → `asset_licenses` (id) — `product_images_license_id_fkey`
- `product_images` (media_asset_id) → `media_assets` (id) — `product_images_media_asset_id_fkey`
- `product_images` (product_id) → `products` (id) — `product_images_product_id_fkey`
- `product_reviews` (order_item_id) → `order_items` (id) — `product_reviews_order_item_id_fkey`
- `product_reviews` (product_id) → `products` (id) — `product_reviews_product_id_fkey`
- `product_reviews` (user_id) → `users` (id) — `product_reviews_user_id_fkey`
- `product_specifications` (definition_id) → `specification_definitions` (id) — `product_specifications_definition_id_fkey`
- `product_specifications` (product_id) → `products` (id) — `product_specifications_product_id_fkey`
- `products` (category_id) → `product_categories` (id) — `products_category_id_fkey`
- `products` (product_brand_id) → `product_brands` (id) — `products_product_brand_id_fkey`
- `sellers` (user_id) → `users` (id) — `sellers_user_id_fkey`

## Accounts and sessions

```mermaid
erDiagram
  locales ||--o{ users : "locale_code"
  roles ||--o{ user_roles : "role_id"
  users ||--o{ user_roles : "user_id"
  users ||--o{ oauth_accounts : "user_id"
  auth_sessions ||--o{ auth_sessions : "replaced_by"
  users ||--o{ auth_sessions : "user_id"
  media_assets ||--o{ user_profiles : "avatar_asset_id"
  users ||--o| user_profiles : "user_id"
```

Foreign keys held by this group:

- `auth_sessions` (replaced_by) → `auth_sessions` (id) — `auth_sessions_replaced_by_fkey`
- `auth_sessions` (user_id) → `users` (id) — `auth_sessions_user_id_fkey`
- `oauth_accounts` (user_id) → `users` (id) — `oauth_accounts_user_id_fkey`
- `user_profiles` (avatar_asset_id) → `media_assets` (id) — `user_profiles_avatar_asset_id_fkey`
- `user_profiles` (user_id) → `users` (id) — `user_profiles_user_id_fkey`
- `user_roles` (role_id) → `roles` (id) — `user_roles_role_id_fkey`
- `user_roles` (user_id) → `users` (id) — `user_roles_user_id_fkey`
- `users` (locale_code) → `locales` (code) — `users_locale_code_fkey`

## Builds and community

```mermaid
erDiagram
  users ||--o{ user_vehicles : "user_id"
  vehicle_configurations ||--o{ user_vehicles : "vehicle_configuration_id"
  media_assets ||--o{ saved_builds : "cover_asset_id"
  users ||--o{ saved_builds : "user_id"
  user_vehicles ||--o{ saved_builds : "user_vehicle_id"
  vehicle_3d_models ||--o{ saved_builds : "vehicle_3d_model_id"
  vehicle_configurations ||--o{ saved_builds : "vehicle_configuration_id"
  saved_builds ||--o{ build_configurations : "saved_build_id"
  build_configurations ||--o{ build_selections : "build_configuration_id"
  materials ||--o{ build_selections : "material_id"
  customization_options ||--o{ build_selections : "option_id"
  vehicle_customization_slots ||--o{ build_selections : "slot_id"
  saved_builds ||--o{ community_posts : "saved_build_id"
  users ||--o{ community_posts : "user_id"
  comments ||--o{ comments : "parent_comment_id"
  community_posts ||--o{ comments : "post_id"
  users ||--o{ comments : "user_id"
  comments ||--o{ likes : "comment_id"
  community_posts ||--o{ likes : "post_id"
  saved_builds ||--o{ likes : "saved_build_id"
  users ||--o{ likes : "user_id"
  generations ||--o{ favorites : "generation_id"
  products ||--o{ favorites : "product_id"
  saved_builds ||--o{ favorites : "saved_build_id"
  users ||--o{ favorites : "user_id"
  users ||--o{ follows : "followed_id"
  users ||--o{ follows : "follower_id"
  users ||--o{ notifications : "user_id"
  users ||--o{ articles : "author_id"
  media_assets ||--o{ articles : "cover_asset_id"
  generations ||--o{ articles : "related_generation_id"
  competitions ||--o{ competition_entries : "competition_id"
  saved_builds ||--o{ competition_entries : "saved_build_id"
  users ||--o{ competition_entries : "user_id"
```

Foreign keys held by this group:

- `articles` (author_id) → `users` (id) — `articles_author_id_fkey`
- `articles` (cover_asset_id) → `media_assets` (id) — `articles_cover_asset_id_fkey`
- `articles` (related_generation_id) → `generations` (id) — `articles_related_generation_id_fkey`
- `build_configurations` (saved_build_id) → `saved_builds` (id) — `build_configurations_saved_build_id_fkey`
- `build_selections` (build_configuration_id) → `build_configurations` (id) — `build_selections_build_configuration_id_fkey`
- `build_selections` (material_id) → `materials` (id) — `build_selections_material_id_fkey`
- `build_selections` (option_id) → `customization_options` (id) — `build_selections_option_id_fkey`
- `build_selections` (slot_id) → `vehicle_customization_slots` (id) — `build_selections_slot_id_fkey`
- `comments` (parent_comment_id) → `comments` (id) — `comments_parent_comment_id_fkey`
- `comments` (post_id) → `community_posts` (id) — `comments_post_id_fkey`
- `comments` (user_id) → `users` (id) — `comments_user_id_fkey`
- `community_posts` (saved_build_id) → `saved_builds` (id) — `community_posts_saved_build_id_fkey`
- `community_posts` (user_id) → `users` (id) — `community_posts_user_id_fkey`
- `competition_entries` (competition_id) → `competitions` (id) — `competition_entries_competition_id_fkey`
- `competition_entries` (saved_build_id) → `saved_builds` (id) — `competition_entries_saved_build_id_fkey`
- `competition_entries` (user_id) → `users` (id) — `competition_entries_user_id_fkey`
- `favorites` (generation_id) → `generations` (id) — `favorites_generation_id_fkey`
- `favorites` (product_id) → `products` (id) — `favorites_product_id_fkey`
- `favorites` (saved_build_id) → `saved_builds` (id) — `favorites_saved_build_id_fkey`
- `favorites` (user_id) → `users` (id) — `favorites_user_id_fkey`
- `follows` (followed_id) → `users` (id) — `follows_followed_id_fkey`
- `follows` (follower_id) → `users` (id) — `follows_follower_id_fkey`
- `likes` (comment_id) → `comments` (id) — `likes_comment_id_fkey`
- `likes` (post_id) → `community_posts` (id) — `likes_post_id_fkey`
- `likes` (saved_build_id) → `saved_builds` (id) — `likes_saved_build_id_fkey`
- `likes` (user_id) → `users` (id) — `likes_user_id_fkey`
- `notifications` (user_id) → `users` (id) — `notifications_user_id_fkey`
- `saved_builds` (cover_asset_id) → `media_assets` (id) — `saved_builds_cover_asset_id_fkey`
- `saved_builds` (user_id) → `users` (id) — `saved_builds_user_id_fkey`
- `saved_builds` (user_vehicle_id) → `user_vehicles` (id) — `saved_builds_user_vehicle_id_fkey`
- `saved_builds` (vehicle_3d_model_id) → `vehicle_3d_models` (id) — `saved_builds_vehicle_3d_model_id_fkey`
- `saved_builds` (vehicle_configuration_id) → `vehicle_configurations` (id) — `saved_builds_vehicle_configuration_id_fkey`
- `user_vehicles` (user_id) → `users` (id) — `user_vehicles_user_id_fkey`
- `user_vehicles` (vehicle_configuration_id) → `vehicle_configurations` (id) — `user_vehicles_vehicle_configuration_id_fkey`

## Tables with no foreign key at all

`competitions`, `content_levels`, `drivetrains`, `locales`, `markets`, `roles`, `specification_definitions`, `transmissions`, `verification_audit`.

## Not drawn

- `vdv_internal.approval_context`: no foreign key, no reference to the catalogue, and it
  exists only for the duration of one statement. See the end of the dictionary.
- `v_content_level_violations`: a view, not a table. It lists rows whose content level
  disagrees with their published status; the dictionary's view list names it.
