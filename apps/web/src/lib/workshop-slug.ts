import { canonicalCity } from './workshop-place';

/**
 * Workshop detail-page ids.
 *
 * The slug is built from the row's own stated identity — brand, name and
 * canonical city — and it keeps Arabic letters: a row whose name exists
 * only in Arabic («الكرنك» in قنا) used to slug to the bare brand
 * (`nissan`, then `nissan-2`, `nissan-3`… by file position), so its link
 * said nothing about the workshop and every id after it moved whenever a
 * row was inserted or the file was reordered. The city goes through
 * `canonicalCity`, so قنا/Qene/Qena rows of one place slug the same way
 * the filter groups them.
 *
 * A collision is settled with a discriminator hashed from the row's own
 * stated fields (district, street, phone, operator, coordinates, source),
 * never from its position: reordering the collection changes no id. Only
 * rows identical in every stated field can still collide after that, and
 * those are indistinguishable duplicates — an ordinal between them is the
 * one case position may decide, and swapping them swaps nothing visible.
 *
 * The ids the old slug produced stay resolvable as aliases
 * (`legacyWorkshopIds`), so a link shared before this change still lands
 * on the same workshop instead of a 404. A legacy id that is also a
 * current id resolves to the current one.
 */

export interface WorkshopSlugRow {
  brand?: string | null;
  name_en?: string | null;
  name_ar?: string | null;
  city?: string | null;
  district?: string | null;
  street?: string | null;
  phone?: string | null;
  operator?: string | null;
  postal_code?: string | null;
  lat?: number | null;
  lng?: number | null;
  source_url?: string | null;
  extra?: { slug?: string } | null;
}

/** Letters and numbers of any script stay; everything else is a separator. */
export function slugifyWorkshopText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

/** cyrb53: small, deterministic across runs and platforms (Math.imul only). */
function stableHash(value: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36).padStart(7, '0') + (h1 >>> 0).toString(36).padStart(7, '0');
}

/** The row's stated identity, in a fixed field order — never its position. */
function identityOf(row: WorkshopSlugRow): string {
  return [
    row.brand,
    row.name_en,
    row.name_ar,
    canonicalCity(row.city ?? null),
    row.district,
    row.street,
    row.phone,
    row.operator,
    row.postal_code,
    row.lat,
    row.lng,
    row.source_url,
  ]
    .map((value) => (value === null || value === undefined ? '' : String(value).trim()))
    .join('|');
}

function baseSlug(row: WorkshopSlugRow): string {
  const stated = row.extra?.slug?.trim();
  if (stated) return stated;
  const base = slugifyWorkshopText(
    [row.brand, row.name_en ?? row.name_ar, canonicalCity(row.city ?? null)]
      .filter(Boolean)
      .join(' '),
  );
  /* A row stating nothing slug-able still needs a stable id, hashed from
     what it does state instead of numbered by where it sits. */
  return base || `ws-${stableHash(identityOf(row)).slice(0, 8)}`;
}

/**
 * One unique id per row, aligned with the input order. The assignment
 * depends only on the rows themselves: the same collection in any order
 * yields the same id for the same row.
 */
export function assignWorkshopIds(rows: readonly WorkshopSlugRow[]): string[] {
  const ids = rows.map(baseSlug);
  /* Append the identity discriminator to every member of a colliding
     group, then re-check: a discriminated id could itself land on
     another row's base slug, and that row then discriminates too. Each
     round lengthens the colliding ids, so this settles; the ordinal
     fallback is only for rows identical in every stated field. */
  for (let round = 0; round < 4; round += 1) {
    const counts = new Map<string, number>();
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    if (![...counts.values()].some((n) => n > 1)) return ids;
    rows.forEach((row, i) => {
      if ((counts.get(ids[i]) ?? 0) > 1) {
        ids[i] = `${ids[i]}-${stableHash(identityOf(row)).slice(0, 8 + round * 3)}`;
      }
    });
  }
  const seen = new Map<string, number>();
  return ids.map((id) => {
    const n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    return n === 1 ? id : `${id}-${n}`;
  });
}

/**
 * The ids the previous slug produced for these rows, in the order given:
 * ASCII-only slug over the raw (uncanonicalised) city, `ws-<position>`
 * when nothing ASCII survived, ordinal suffixes for collisions. Kept only
 * so already-shared links keep resolving; nothing new is minted here.
 * `positions` are the rows' indexes in the full collection, which is what
 * the old `ws-<i>` fallback numbered by.
 */
export function legacyWorkshopIds(
  rows: readonly WorkshopSlugRow[],
  positions?: readonly number[],
): string[] {
  const seen = new Map<string, number>();
  return rows.map((row, i) => {
    const stated = row.extra?.slug?.trim();
    const base =
      stated ||
      [row.brand, row.name_en ?? row.name_ar, row.city]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') ||
      `ws-${positions?.[i] ?? i}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  });
}

/**
 * Legacy id → current id, for every row whose id changed. A legacy id
 * that some row now owns as its current id is left out: the current
 * owner wins, and the alias must not shadow it.
 */
export function workshopIdAliases(
  rows: readonly WorkshopSlugRow[],
  ids: readonly string[],
  positions?: readonly number[],
): Map<string, string> {
  const current = new Set(ids);
  const aliases = new Map<string, string>();
  legacyWorkshopIds(rows, positions).forEach((legacy, i) => {
    if (legacy !== ids[i] && !current.has(legacy) && !aliases.has(legacy)) {
      aliases.set(legacy, ids[i]);
    }
  });
  return aliases;
}
