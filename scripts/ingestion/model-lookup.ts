/**
 * Brand-scoped model resolution, shared by the import paths.
 *
 * A model slug is unique inside its brand (0046), so a lookup that does not carry the
 * record's own brand hands the record another brand's row: Renault and Dacia both sell
 * a Duster. This module is the one place that decides what a lookup found, and it
 * refuses rather than guesses when the answer is not exactly one row.
 *
 * Normalization is for comparison only. The row keeps the name the source printed.
 */

export type ModelLookup =
  | { kind: 'found'; modelId: string }
  | { kind: 'miss'; brandId: string; normalizedName: string }
  | {
      kind: 'ambiguous';
      brandId: string;
      normalizedName: string;
      candidateIds: string[];
    };

export function normalizeModelName(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .replace(/\s+/g, ' ');
}

export interface ModelRow {
  id: string;
  name: string;
  /** Names the catalogue accepts for this row. They are read inside the same brand. */
  aliases?: readonly string[] | null;
}

/**
 * What the brand-scoped rows say about `name`.
 *
 * The caller passes only rows that belong to `brandId`: this function cannot widen the
 * search across brands, and it does not fall back to a slug or to a LIKE match. One
 * matching row is `found`; none is `miss`; more than one is `ambiguous`, and both of the
 * last two are a refusal at the call site, never an automatic insert or link.
 */
export function resolveModelLookup(
  brandId: string,
  name: string,
  aliases: readonly string[],
  rows: readonly ModelRow[],
): ModelLookup {
  const wanted = new Set(
    [name, ...aliases].map(normalizeModelName).filter((value) => value.length > 0),
  );
  const normalizedName = normalizeModelName(name);
  const candidateIds = [
    ...new Set(
      rows
        .filter((row) =>
          [row.name, ...(row.aliases ?? [])]
            .map(normalizeModelName)
            .some((candidate) => wanted.has(candidate)),
        )
        .map((row) => row.id),
    ),
  ];
  if (candidateIds.length === 1) {
    return { kind: 'found', modelId: candidateIds[0] };
  }
  if (candidateIds.length === 0) {
    return { kind: 'miss', brandId, normalizedName };
  }
  return { kind: 'ambiguous', brandId, normalizedName, candidateIds };
}

/** The sentence a refused lookup throws. One place, so both import paths say the same thing. */
export function describeLookupRefusal(lookup: ModelLookup): string {
  if (lookup.kind === 'found') {
    throw new Error('describeLookupRefusal: the lookup found a row, there is nothing to refuse');
  }
  if (lookup.kind === 'miss') {
    return `vehicle_models: no row named "${lookup.normalizedName}" under brand ${lookup.brandId}: refused, nothing created`;
  }
  return `vehicle_models: "${lookup.normalizedName}" is ambiguous under brand ${lookup.brandId} (${lookup.candidateIds.join(', ')}): refused, nothing linked`;
}

/** The reason recorded when a source row carries a make the brand does not own. */
export const MAKE_MISMATCH = 'make_mismatch';
