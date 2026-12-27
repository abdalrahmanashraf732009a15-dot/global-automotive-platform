/**
 * What a visitor may see about where a row came from (META-016 section 5).
 *
 * Three states, and they are different facts:
 *
 *   shown    the source is on the allowlist: its name, its URL and the day it was
 *            read are all published
 *   blocked  a source is recorded, and the policy withholds it: the page says so in
 *            generic terms and shows no identifier, no link and no date, because
 *            each of those would name the source the allowlist just withheld
 *   missing  the row records no source at all
 *
 * The two failing states are kept apart because they call for different work: a
 * missing source is a gap in the data, a blocked one is a licence that is not in
 * place. Collapsing them would send someone to fix the wrong thing.
 *
 * The URL and the date travel together with the name and never without it: a link
 * is a source identifier, so publishing it for a withheld source would undo the
 * withholding.
 */
export type SourceState = 'shown' | 'blocked' | 'missing';

export interface SourceView {
  state: SourceState;
  name: string | null;
  url: string | null;
  fetchedAt: string | null;
}

/**
 * @param allowedName the name `publicSourceName` returned, or null when the
 *                    allowlist withholds it
 * @param recordedName the raw name the row joins to, which separates blocked from
 *                    missing
 */
export function sourceView(
  allowedName: string | null,
  recordedName: string | null,
  url: string | null,
  fetchedAt: Date | string | null,
): SourceView {
  if (allowedName === null) {
    return {
      state: recordedName === null ? 'missing' : 'blocked',
      name: null,
      url: null,
      fetchedAt: null,
    };
  }
  const date =
    fetchedAt === null ? null : fetchedAt instanceof Date ? fetchedAt.toISOString() : fetchedAt;
  return { state: 'shown', name: allowedName, url: url ?? null, fetchedAt: date };
}
