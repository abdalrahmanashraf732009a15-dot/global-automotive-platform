/**
 * Hand-written companion to the generated file: re-exports every generated type
 * plus Kysely's Selectable/Insertable/Updateable helpers. Selectable<T> unwraps
 * Generated<>/ColumnType<> to the read-side type. kysely is a TYPES-ONLY
 * dependency (J3): no runtime code imports it.
 */
export * from './generated/db-types';
export type { Insertable, Selectable, Updateable } from 'kysely';
