/**
 * Type-level test for the generated schema types (J3 task 5). Runs under
 * `pnpm --filter @gap/db typecheck` (tsc); a wrong mapping is a compile error.
 * Five key tables: users, auth_sessions, asset_licenses, vehicle_configurations,
 * vehicle_models. The order named "vehicles"; the schema has no `vehicles`
 * table - the catalogue core is vehicle_configurations + vehicle_models, so
 * vehicle_models stands in for it (documented in ADR-S03-db-types.md).
 */
import { expectTypeOf } from 'expect-type';
import type {
  AccountStatus,
  AssetLicenses,
  AuthSessions,
  Generated,
  Selectable,
  Timestamp,
  Users,
  VehicleConfigurations,
  VehicleModels,
} from '../db-types';

// users
expectTypeOf<Selectable<Users>['id']>().toEqualTypeOf<string>();
expectTypeOf<Selectable<Users>['email']>().toEqualTypeOf<string>();
expectTypeOf<Selectable<Users>['password_hash']>().toEqualTypeOf<string | null>();
expectTypeOf<Selectable<Users>['status']>().toEqualTypeOf<AccountStatus>();
expectTypeOf<Selectable<Users>['created_at']>().toEqualTypeOf<Date>();

// auth_sessions
expectTypeOf<Selectable<AuthSessions>['token_hash']>().toEqualTypeOf<string>();
expectTypeOf<Selectable<AuthSessions>['family_id']>().toEqualTypeOf<string>();
expectTypeOf<Selectable<AuthSessions>['expires_at']>().toEqualTypeOf<Date>();
expectTypeOf<Selectable<AuthSessions>['revoked_at']>().toEqualTypeOf<Date | null>();

// asset_licenses (licence evidence table)
expectTypeOf<Selectable<AssetLicenses>>().toHaveProperty('id');

// vehicle_configurations
expectTypeOf<Selectable<VehicleConfigurations>['content_level']>().toEqualTypeOf<number>();
expectTypeOf<Selectable<VehicleConfigurations>['trim_id']>().toEqualTypeOf<string>();

// vehicle_models (stands in for the order's "vehicles" - no such table exists)
expectTypeOf<Selectable<VehicleModels>['body_style']>().toEqualTypeOf<string | null>();
expectTypeOf<Selectable<VehicleModels>['brand_id']>().toEqualTypeOf<string>();

// mappings: timestamptz -> Date on reads; defaults/identity wrap in Generated<>
expectTypeOf<Timestamp>().not.toBeAny();
expectTypeOf<Generated<string>>().not.toBeAny();
