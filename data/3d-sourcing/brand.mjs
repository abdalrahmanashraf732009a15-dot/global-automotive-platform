/**
 * Brand exclusion for 3D models (order 056, WP46).
 *
 * The order names one brand that may not appear as a 3D model: Mercedes. The reason it
 * gives is a licence one, and the same reasoning covers the badges around it (AMG,
 * Maybach), so they travel with it. The check reads the title, the tags and the model
 * description, because a model titled "S-Class" with a mercedes tag is the same problem
 * as one titled "Mercedes".
 *
 * This is a block-list, not a brand classifier: it refuses what the order names and
 * makes no claim about the rest. A model of another real marque still carries a
 * trademark question that a licence does not settle, which is why the score rewards a
 * generic body and the report says so.
 */

export const BLOCKED_BRANDS = [
  { id: 'mercedes', pattern: /\bmercedes(?:[\s-]*benz)?\b|\bmaybach\b|\bamg\b/i },
];

/**
 * @param {{title?: string, tags?: string[], description?: string}} candidate
 * @returns {{blocked: boolean, brand: string|null, where: string|null}}
 */
export function blockedBrand(candidate) {
  const fields = [
    ['title', candidate?.title ?? ''],
    ['tags', Array.isArray(candidate?.tags) ? candidate.tags.join(' ') : ''],
    ['description', candidate?.description ?? ''],
  ];
  for (const rule of BLOCKED_BRANDS) {
    for (const [where, text] of fields) {
      if (text && rule.pattern.test(text)) return { blocked: true, brand: rule.id, where };
    }
  }
  return { blocked: false, brand: null, where: null };
}
