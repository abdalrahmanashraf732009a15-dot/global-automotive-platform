/**
 * Brand-scoped model resolution, shared by both import paths.
 *
 * A model slug is unique inside its brand (0046), so a lookup that does not carry the
 * record's own brand hands the record another brand's row: Renault and Dacia both sell
 * a Duster. This module is the one place that decides what a lookup found, and it
 * refuses rather than guesses when the answer is not exactly one row.
 *
 * Normalization is for comparison only. The row keeps the name the source printed.
 *
 * Plain ESM on purpose: `packages/db/scripts/import-cars-pass.mjs` runs under node with
 * no TypeScript step, and it must make the same decision as the TypeScript ingestion
 * path rather than carry a second copy of it. Types live in `model-lookup.d.ts`.
 */

import {
  foldHomoglyphs,
  gluedBrandRest,
  isPendingModel,
  stripBrandPrefixTokens,
  stripModelIdentityTokens,
} from '../../packages/db/scripts/lib/pending-models.mjs';

export const MAKE_MISMATCH = 'make_mismatch';

/**
 * @param {string} value
 * @returns {string}
 */
export function normalizeModelName(value) {
  if (typeof value !== 'string') return '';
  /* Cyrillic/Greek/small-caps lookalikes («Сorolla») are the same spelling
     the export and pool fold; without it the seed created a second model. */
  return foldHomoglyphs(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/æ/gi, 'ae')
    .replace(/œ/gi, 'oe')
    .replace(/ß/gi, 'ss')
    .replace(/ł/gi, 'l')
    .replace(/ø/gi, 'o')
    .replace(/đ/gi, 'd')
    .replace(/ð/gi, 'd')
    .replace(/þ/gi, 'th')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/ی/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/ڤ/g, 'ف')
    .replace(/پ/g, 'ب')
    .replace(/چ/g, 'ج')
    .replace(/گ/g, 'ك')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .replace(/\s+/g, ' ');
}

/**
 * Identity comparison key: spelling punctuation and Arabic letter variants
 * do not create a second distinct model. "500 X" and "500X", "CR-V" and
 * "CRV", and كورولة/كوروله are one identity; if both spellings already exist
 * as separate rows the lookup is ambiguous and refuses.
 */
const CORPORATE_SUFFIXES = new Set([
  'motor',
  'motors',
  'automobile',
  'automobiles',
  'automotive',
  'auto',
  'cars',
  'vehicles',
  'mobility',
  'company',
  'co',
  'corporation',
  'corp',
  'limited',
  'group',
  'holdings',
  'inc',
  'ltd',
  'llc',
  'gmbh',
  /* «Ram Trucks» is Ram, the same fold candidate-pool and the 595
     export apply; without it the manufacturer seed created a second
     ram-trucks brand the cars-pass importer then refused as a twin. */
  'trucks',
  'sa',
  'ag',
  'bv',
]);

function identityTokens(value) {
  return normalizeModelName(value)
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/ـ/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .split(' ')
    .filter(Boolean);
}

export function normalizeModelIdentity(value) {
  const tokens = identityTokens(value);
  /* «Toyota Motor Corporation» / «Kia Corporation» / «Great Wall Motors»
     are the brand, not a second one: trailing legal suffixes are not
     identity, the same rule candidate-pool and the 595 export apply. */
  while (tokens.length > 1 && CORPORATE_SUFFIXES.has(tokens[tokens.length - 1])) tokens.pop();
  return tokens.join('');
}

/* Identity variants of a model name inside its brand: the full spelling
   and, when the brand is known, the spelling with the brand prefix (and
   any legal suffix after it) stripped at a token boundary — «Toyota
   Corolla» and «Toyota Motor Corolla» under Toyota are Corolla, while
   MG5 under MG keeps its name. */
function identityVariants(value, brandName) {
  const variants = new Set([normalizeModelIdentity(value)]);
  /* Every brand spelling strips: «Chevy Optra» under Chevrolet resolves
     to the existing Optra row instead of seeding a second model. */
  const tokens = identityTokens(value);
  /* «2024 Toyota Corolla» / «Sedan Toyota Corolla»: qualifier or body
     before the brand must not hide the brand prefix, or the record
     misses the existing row (and a held alias row) and seeds a second. */
  let qualified = tokens;
  while (
    qualified.length > 1 &&
    (['new', 'all', 'next', 'generation', 'gen', 'my', 'the'].includes(qualified[0]) ||
      /^(19|20)\d{2}$/.test(qualified[0]))
  )
    qualified = qualified.slice(1);
  const bases = [tokens, qualified, stripModelIdentityTokens(qualified)];
  let rest = tokens;
  for (const base of bases) {
    const stripped = stripBrandPrefixTokens(base, brandName, identityTokens);
    if (stripped.length && stripped.length < base.length) {
      variants.add(stripped.join(''));
      rest = stripped;
    }
    /* «Corolla Toyota»: trailing brand is the same identity. */
    const brandTokens = identityTokens(brandName ?? '');
    if (
      brandTokens.length &&
      base.length > brandTokens.length &&
      brandTokens.every((t, i) => base[base.length - brandTokens.length + i] === t)
    )
      /* The head left after a trailing brand («LS Corolla Toyota»)
         folds its trim/body/year tokens like any other spelling. */
      variants.add(stripModelIdentityTokens(base.slice(0, -brandTokens.length)).join(''));
  }
  /* A year/trim/body folded into the model field («Corolla 2024»,
     «Corolla LS», «Sedan Corolla», «New Corolla») resolves to the base
     model row instead of seeding a second model, the same fold pool
     and export identity apply. */
  for (const base of [tokens, rest, qualified]) {
    const stripped = stripModelIdentityTokens(base);
    if (stripped.length && stripped.length < base.length) variants.add(stripped.join(''));
  }
  const glued = gluedBrandRest(normalizeModelIdentity(value), brandName);
  if (glued) variants.add(glued);
  return [...variants].filter(Boolean);
}

/**
 * What the brand-scoped rows say about `name`.
 *
 * The caller passes only rows that belong to `brandId`: this function cannot widen the
 * search across brands, and it does not fall back to a slug or to a LIKE match. One
 * matching row is `found`; none is `miss`; more than one is `ambiguous`, and both of the
 * last two are a refusal at the call site, never an automatic insert or link.
 *
 * @param {string} brandId
 * @param {string} name
 * @param {readonly string[]} aliases
 * @param {readonly { id: string, name: string, aliases?: readonly string[] | null }[]} rows
 * @returns {{ kind: 'found', modelId: string }
 *   | { kind: 'miss', brandId: string, normalizedName: string }
 *   | { kind: 'ambiguous', brandId: string, normalizedName: string, candidateIds: string[] }}
 */
export function resolveModelLookup(brandId, name, aliases, rows, brandName) {
  const wanted = new Set(
    [name, ...(aliases ?? [])].flatMap((value) => identityVariants(value, brandName)),
  );
  const normalizedName = normalizeModelName(name);
  const candidateIds = [
    ...new Set(
      rows
        .filter((row) =>
          [row.name, ...(row.aliases ?? [])]
            .flatMap((value) => identityVariants(value, brandName))
            .some((candidate) => wanted.has(candidate)),
        )
        .map((row) => row.id),
    ),
  ];
  if (candidateIds.length === 1) {
    /* The resolved row itself is checked, not only the record's fields:
       a record naming «Cruze» that resolves through an alias onto the
       held Optra row must not write configurations under it. */
    const row = rows.find((r) => r.id === candidateIds[0]);
    const resolvedBrand = brandName ?? row?.brand_name ?? row?.brandName;
    if (
      row &&
      resolvedBrand &&
      [row.name, ...(row.aliases ?? [])].some((value) => isPendingModel(resolvedBrand, value))
    ) {
      return { kind: 'pending', modelId: candidateIds[0], normalizedName };
    }
    return { kind: 'found', modelId: candidateIds[0] };
  }
  if (candidateIds.length === 0) {
    return { kind: 'miss', brandId, normalizedName };
  }
  return { kind: 'ambiguous', brandId, normalizedName, candidateIds };
}

/**
 * The same decision, read from the database: this function never writes.
 *
 * Both import paths call it before anything else, so a miss or an ambiguity is known
 * before any insert is considered. Creating a row is a separate, explicit step that the
 * caller takes on purpose; it is never the result of a lookup.
 *
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> }} client
 * @param {string} brandId
 * @param {string} name
 * @param {readonly string[]} aliases
 * @returns {Promise<import('./model-lookup.js').ModelLookup>}
 */
export async function lookupModel(client, brandId, name, aliases = [], brandName) {
  /* Active aliases (0064) are identity too: a record naming a model by its
     market/export/former name must resolve to that model, not miss and be
     seeded as a second distinct model. The table may not exist yet on a
     database before 0064, so its presence is checked, never assumed. */
  const aliasesTable = await client.query(
    "SELECT to_regclass('public.model_aliases') IS NOT NULL AS present",
  );
  const { rows } = aliasesTable.rows[0]?.present
    ? await client.query(
        `SELECT m.id, m.name, b.name AS brand_name,
                COALESCE(array_agg(a.alias_name) FILTER (WHERE a.alias_name IS NOT NULL), ARRAY[]::text[])
                  || COALESCE(array_agg(a.alias_name_ar) FILTER (WHERE a.alias_name_ar IS NOT NULL), ARRAY[]::text[])
                  AS aliases
           FROM vehicle_models m
           JOIN brands b ON b.id = m.brand_id
          LEFT JOIN model_aliases a
             ON a.model_id = m.id AND a.brand_id = $1 AND a.status = 'active'
          WHERE m.brand_id = $1
          GROUP BY m.id, m.name, b.name`,
        [brandId],
      )
    : await client.query(
        `SELECT m.id, m.name, b.name AS brand_name FROM vehicle_models m JOIN brands b ON b.id = m.brand_id WHERE m.brand_id = $1`,
        [brandId],
      );
  return resolveModelLookup(brandId, name, aliases, rows, brandName);
}

/**
 * The sentence a refused lookup throws. One place, so both import paths say the same thing.
 *
 * @param {import('./model-lookup.js').ModelLookup} lookup
 * @returns {string}
 */
export function describeLookupRefusal(lookup) {
  if (lookup.kind === 'found') {
    throw new Error('describeLookupRefusal: the lookup found a row, there is nothing to refuse');
  }
  if (lookup.kind === 'pending') {
    return `vehicle_models: "${lookup.normalizedName}" resolves to a model held pending live-595 identity resolution: refused, nothing linked`;
  }
  if (lookup.kind === 'miss') {
    return `vehicle_models: no row named "${lookup.normalizedName}" under brand ${lookup.brandId}: refused, nothing created`;
  }
  return `vehicle_models: "${lookup.normalizedName}" is ambiguous under brand ${lookup.brandId} (${lookup.candidateIds.join(', ')}): refused, nothing linked`;
}
