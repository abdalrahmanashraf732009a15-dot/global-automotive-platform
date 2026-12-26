/** Types for `model-resolve.mjs`, the cars-pass importer's model lookup. */

import type { ModelLookup } from '../../../../scripts/ingestion/model-lookup.js';

export interface ModelQueryClient {
  query(sql: string, params?: unknown[]): Promise<{ rows: Array<{ id: string; name: string }> }>;
}

export declare function lookupModel(
  client: ModelQueryClient,
  brandId: string,
  name: string,
  aliases?: readonly string[],
): Promise<ModelLookup>;

export declare function resolveModel(
  client: ModelQueryClient,
  record: { brandId: string; name: string; aliases?: readonly string[] },
): Promise<string>;

export { describeLookupRefusal } from '../../../../scripts/ingestion/model-lookup.js';
