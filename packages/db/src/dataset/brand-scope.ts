/**
 * Which brands this catalogue is allowed to import, and which ones the owner moved out of
 * the launch scope.
 *
 * Two lists, one place, because the reason a brand is refused has to be readable without
 * guessing: a brand outside both lists has never been approved, and a brand on the deferred
 * list was approved for a later phase and is refused now on purpose.
 *
 * The owner's decision (2026-12-09): SEAT, Citroen, Opel, Skoda, JAC, Isuzu and Subaru are
 * out of the Egypt and Gulf launch scope and deferred for future expansion. Deferring a
 * brand is a scope decision about the launch, not a judgement about the data: anything
 * already collected about a deferred brand stays where it is, stays readable, and is not
 * deleted. `collected` records what the dataset holds for it at the time of the decision,
 * so the next reader does not have to rediscover that the answer is "nothing yet".
 */

/** The ten brands the owner approved for this phase (his decision, 2026-12-08). A make
 *  outside both lists is refused with `brand_not_approved`. */
export const APPROVED_BRANDS: ReadonlySet<string> = new Set([
  'audi',
  'bmw',
  'chery',
  'chevrolet',
  'lexus',
  'mercedes-benz',
  'mg',
  'mitsubishi',
  'nissan',
  'toyota',
]);

export type DeferredBrand = {
  /** The name the dataset and the site use. */
  name: string;
  /** When the owner deferred it, so a reader knows which decision this is. */
  deferredAt: string;
  /** Why it is refused today, in one sentence a rejection can carry. */
  reason: string;
  /** What the dataset holds for this brand, as of the decision. Checked by the test beside
   *  this file, which scans data/vehicles and fails if this sentence stops being true. */
  collected: string;
};

/** The seven brands deferred out of the Egypt and Gulf launch scope (owner decision,
 *  2026-12-09), kept in one explicit list so nobody has to guess why a brand is refused. */
export const DEFERRED_BRANDS: ReadonlyMap<string, DeferredBrand> = new Map<string, DeferredBrand>([
  [
    'seat',
    {
      name: 'SEAT',
      deferredAt: '2026-12-09',
      reason: 'deferred out of the Egypt and Gulf launch scope for future expansion',
      collected: 'no dataset files and no source rows at the time of the decision',
    },
  ],
  [
    'citroen',
    {
      name: 'Citroen',
      deferredAt: '2026-12-09',
      reason: 'deferred out of the Egypt and Gulf launch scope for future expansion',
      collected: 'no dataset files and no source rows at the time of the decision',
    },
  ],
  [
    'opel',
    {
      name: 'Opel',
      deferredAt: '2026-12-09',
      reason: 'deferred out of the Egypt and Gulf launch scope for future expansion',
      collected: 'no dataset files and no source rows at the time of the decision',
    },
  ],
  [
    'skoda',
    {
      name: 'Skoda',
      deferredAt: '2026-12-09',
      reason: 'deferred out of the Egypt and Gulf launch scope for future expansion',
      collected: 'no dataset files and no source rows at the time of the decision',
    },
  ],
  [
    'jac',
    {
      name: 'JAC',
      deferredAt: '2026-12-09',
      reason: 'deferred out of the Egypt and Gulf launch scope for future expansion',
      collected: 'no dataset files and no source rows at the time of the decision',
    },
  ],
  [
    'isuzu',
    {
      name: 'Isuzu',
      deferredAt: '2026-12-09',
      reason: 'deferred out of the Egypt and Gulf launch scope for future expansion',
      collected: 'no dataset files and no source rows at the time of the decision',
    },
  ],
  [
    'subaru',
    {
      name: 'Subaru',
      deferredAt: '2026-12-09',
      reason: 'deferred out of the Egypt and Gulf launch scope for future expansion',
      collected: 'no dataset files and no source rows at the time of the decision',
    },
  ],
]);

export type BrandScope =
  | { status: 'approved' }
  | { status: 'deferred'; brand: DeferredBrand }
  | { status: 'not_approved' };

/** What the importer is allowed to do with one make slug, and nothing else. */
export function brandScope(makeSlug: string): BrandScope {
  const key = makeSlug.trim().toLowerCase();
  if (APPROVED_BRANDS.has(key)) return { status: 'approved' };
  const deferred = DEFERRED_BRANDS.get(key);
  if (deferred) return { status: 'deferred', brand: deferred };
  return { status: 'not_approved' };
}
