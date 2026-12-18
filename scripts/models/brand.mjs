/**
 * Brand exclusion for 3D models (order 056, WP46; amended by decision 064).
 *
 * Order 056 named one brand that may not appear as a 3D model: Mercedes, on a licence
 * argument. Decision 064 (18 Dec 2026) lifted that exclusion: the brand may appear, and what
 * replaces the block is the credit rule - the marque, the model name and the author are
 * published beside the model in the viewer, the same way a CC-BY model carries its
 * attribution. The list is therefore empty, and it stays here as the mechanism a future
 * order would use rather than a rule nobody can find.
 *
 * The rejections recorded before 064 keep their reason and their date in
 * data/models/rejections.json; they are history, not a claim about the rule now.
 *
 * This is a block-list, not a brand classifier. A model of a real marque still carries a
 * trademark question that a licence does not settle, which is why the score rewards a
 * generic body and the report says so.
 */

export const BLOCKED_BRANDS = [];

/**
 * @param {{title?: string, tags?: string[], description?: string}} candidate
 * @param {{id: string, pattern: RegExp}[]} [rules] the list to test, defaulting to the policy's own
 * @returns {{blocked: boolean, brand: string|null, where: string|null}}
 */
export function blockedBrand(candidate, rules = BLOCKED_BRANDS) {
  const fields = [
    ['title', candidate?.title ?? ''],
    ['tags', Array.isArray(candidate?.tags) ? candidate.tags.join(' ') : ''],
    ['description', candidate?.description ?? ''],
  ];
  for (const rule of rules) {
    for (const [where, text] of fields) {
      if (text && rule.pattern.test(text)) return { blocked: true, brand: rule.id, where };
    }
  }
  return { blocked: false, brand: null, where: null };
}
