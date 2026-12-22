/**
 * A row whose name says one component and whose category says another is a
 * mis-filed row, and a mis-filed row must not reach a catalogue page: a brake
 * drum listed under brake shoes looks like a part, reads like a part, and is
 * wrong in a way nobody can see on the page.
 *
 * The rule is deliberately narrow. It only judges the components whose words are
 * unambiguous in the catalogues this repository reads, and only when a row's name
 * names a different one of them than its category does. A name that names no
 * component at all is not judged here, because a guess is not evidence: this
 * guard can hold a row, and cannot approve one.
 *
 * `scripts/parts/validate-parts.ts` runs it over every row of a feed before
 * anything is written, so a conflicting row stops at the gate instead of becoming
 * a draft that a reviewer has to catch by eye.
 */
const COMPONENT_WORDS: Readonly<Record<string, readonly string[]>> = {
  'brake-shoe': ['brake shoe', 'brake shoes', 'shoe set', 'bremsbackensatz'],
  'brake-drum': ['brake drum', 'brake drums', 'bremstrommel'],
  'brake-disc': ['brake disc', 'brake discs', 'bremsscheibe'],
  'brake-caliper': ['brake caliper', 'brake calipers', 'bremssattel'],
  'spark-plug': ['spark plug', 'spark plugs', 'zündkerze', 'zundkerze'],
};

/**
 * Why this row may not be published, or null when nothing in its name contradicts
 * its category.
 */
export function categoryConflict(name: string, categoryCode: string): string | null {
  const text = (name ?? '').toLowerCase();
  if (!text.trim()) return null;
  for (const [code, words] of Object.entries(COMPONENT_WORDS)) {
    if (code === categoryCode) continue;
    const other = words.find((word) => text.includes(word));
    if (other) return `the name says "${other}" but the category is ${categoryCode}`;
  }
  return null;
}

/**
 * A source name that says it is not a real source. The registry in provenance.ts
 * is the only place a source may be named, and this keeps a row that names itself
 * a fixture, a preview, a test, a dummy, a sample or a placeholder out of the
 * importer even if someone registers it there.
 */
const NOT_A_SOURCE = /(fixture|preview|dummy|sample|placeholder|\btest\b|\btesting\b)/i;

export function refusedSourceName(name: string): boolean {
  return NOT_A_SOURCE.test(name);
}
