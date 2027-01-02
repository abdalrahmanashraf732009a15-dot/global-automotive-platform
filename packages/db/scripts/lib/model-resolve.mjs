/* Model resolution for the cars-pass importer.
 *
 * The decision itself lives in `scripts/ingestion/model-lookup.js`, the same module the
 * NHTSA ingestion path uses, so the two importers cannot drift: a model is found only
 * inside its own brand, and a miss or an ambiguity is a refusal, never a link to
 * whichever row came back first.
 *
 * Finding is all this module does. It creates nothing: the importer's own insert is a
 * separate path with its own authority, and it does not start here.
 */
import {
  describeLookupRefusal,
  lookupModel as lookupModelInBrand,
} from '../../../../scripts/ingestion/model-lookup.js';

export { describeLookupRefusal };

/**
 * Find this record's model inside its brand. Read-only.
 *
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> }} client
 * @param {string} brandId
 * @param {string} name
 * @param {string[]} [aliases]
 */
export function lookupModel(client, brandId, name, aliases = [], brandName) {
  return lookupModelInBrand(client, brandId, name, aliases, brandName);
}

/**
 * The id of the model this record belongs to, or a refusal.
 *
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> }} client
 * @param {{ brandId: string, name: string, aliases?: string[] }} record
 * @returns {Promise<string>}
 */
export async function resolveModel(client, record) {
  const lookup = await lookupModel(
    client,
    record.brandId,
    record.name,
    record.aliases ?? [],
    record.brandName,
  );
  if (lookup.kind !== 'found') {
    throw new Error(describeLookupRefusal(lookup));
  }
  return lookup.modelId;
}
