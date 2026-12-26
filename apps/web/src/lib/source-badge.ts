/**
 * The "one source" badge on a car's page.
 *
 * It counts one thing: the distinct documents (`data_sources` rows) named by the
 * car's own rows — its configuration, its engine configuration, its dimensions row
 * and its specification rows. That is a count of recorded sources and nothing more.
 * It does not say a value was checked field by field, that the documents are
 * independent of one another, or that they agree with one another.
 *
 * The badge prints only where that count supports it and the record is still live:
 * exactly one document, and a status of `unverified`, `in_review` or `verified`. A
 * car with no source, with more than one, with a retired status (`rejected`,
 * `deprecated`) or with no status at all prints nothing. An absent badge is the
 * honest answer where the count alone cannot carry a claim.
 */

/** The statuses a badge may print under. `rejected` and `deprecated` are retired
 *  records, and a missing status is a record that states none: neither prints. */
export const BADGED_STATUSES = ['unverified', 'in_review', 'verified'] as const;

/** The one message key this badge uses. */
export type SourceBadgeKey = 'oneSource';

/**
 * The badge for a car, or null for no badge.
 *
 * `sourceCount` is the number of distinct documents the car's rows name, which the
 * car page reads from the API's own `sources` list. `status` is the record's
 * `verificationStatus`.
 */
export function sourceBadgeKey(
  sourceCount: number,
  status: string | null | undefined,
): SourceBadgeKey | null {
  if (sourceCount !== 1) return null;
  if (status == null) return null;
  return (BADGED_STATUSES as readonly string[]).includes(status) ? 'oneSource' : null;
}
