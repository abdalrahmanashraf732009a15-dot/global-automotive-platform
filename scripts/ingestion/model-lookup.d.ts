/** Types for `model-lookup.js`, which both import paths share. */

export type ModelLookup =
  | { kind: 'found'; modelId: string }
  | { kind: 'pending'; modelId: string; normalizedName: string }
  | { kind: 'miss'; brandId: string; normalizedName: string }
  | {
      kind: 'ambiguous';
      brandId: string;
      normalizedName: string;
      candidateIds: string[];
    };

export interface ModelRow {
  id: string;
  name: string;
  /** Names the catalogue accepts for this row. They are read inside the same brand. */
  aliases?: readonly string[] | null;
  brand_name?: string;
  brandName?: string;
}

export declare function normalizeModelName(value: string): string;
export declare function normalizeModelIdentity(value: string): string;

export declare function resolveModelLookup(
  brandId: string,
  name: string,
  aliases: readonly string[],
  rows: readonly ModelRow[],
  brandName?: string,
): ModelLookup;

/** Read-only: the same decision, taken from the brand's rows. Never writes. */
export declare function lookupModel(
  client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: ModelRow[] }> },
  brandId: string,
  name: string,
  aliases?: readonly string[],
  brandName?: string,
): Promise<ModelLookup>;

export declare function describeLookupRefusal(lookup: ModelLookup): string;

/** The reason recorded when a source row carries a make the brand does not own. */
export declare const MAKE_MISMATCH: 'make_mismatch';
