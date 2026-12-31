/**
 * Mark the transferred fitment claims as reference-only, on demand.
 *
 * The 9,521 claims in feeds/ngk-2026-fitments.json (7,260) and
 * feeds/ate-2026-drum-brakes-fitments.json (2,261) were read out of two
 * manufacturer catalogues. Reading a catalogue page is not a review, so a
 * claim that came from one is `unverified` and `is_reference_only`: it may
 * seed a suggestion, and it must never be shown as a verified or guaranteed
 * fitment. Migration 0061 marks the rows already in the database and holds
 * the invariant in the schema; this script is the same marking as a safe,
 * re-runnable operation for a database that was imported after the migration
 * ran, or to prove the state without writing anything.
 *
 * Identification is by provenance, never by count: a `compatibility_records`
 * row whose `source_url` is a page of one of the two catalogue PDFs, or whose
 * `source_id` is the registered `data_sources` row for one of them. Rows a
 * reviewer has already verified are left alone (approval is the explicit end
 * of reference-only), and `products` — including the 979 draft catalogue
 * parts — is never touched.
 *
 * Safe by default: with no flag it only reports (dry-run). `--apply` writes,
 * in one transaction, and only rows not yet marked, so running it twice marks
 * nothing the second time.
 *
 * Usage:
 *   tsx scripts/parts/mark-transferred-fitments.ts            # report only
 *   tsx scripts/parts/mark-transferred-fitments.ts --apply    # mark
 */
import { connect, getSource, type DbClient } from './provenance.js';

/** The two registered sources the transferred claims were read from. */
export const TRANSFERRED_SOURCE_KEYS = ['ngk-catalogue-2026', 'ate-drum-brakes-2026'] as const;

/** Feed sizes, for the report: 7,260 NGK + 2,261 ATE = 9,521 claims. */
export const TRANSFERRED_FEED_CLAIMS: Readonly<Record<string, number>> = {
  'ngk-catalogue-2026': 7260,
  'ate-drum-brakes-2026': 2261,
};

/** The catalogue PDF urls, from the registry — the same urls 0061 names. */
export const TRANSFERRED_SOURCE_URLS: readonly string[] = TRANSFERRED_SOURCE_KEYS.map(
  (key) => getSource(key).url,
);

/**
 * The provenance predicate, shared by the count and the update so the report
 * can never describe a different set of rows than the write touches.
 * starts_with, not LIKE: the catalogue file names contain underscores, which
 * LIKE would read as wildcards. $1/$2 are the two catalogue urls.
 */
export const TRANSFERRED_PREDICATE = `(
  starts_with(cr.source_url, $1)
  OR starts_with(cr.source_url, $2)
  OR cr.source_id IN (SELECT ds.id FROM data_sources ds WHERE ds.url IN ($1, $2))
)`;

export interface MarkingReport {
  /** Transferred rows in the table, marked or not, excluding verified rows. */
  transferred: number;
  /** Of those, already marked reference-only before this run. */
  alreadyMarked: number;
  /** Rows this run marked (0 on a dry-run and on every re-run). */
  markedNow: number;
  /** Transferred rows a reviewer has verified: never marked, never demoted. */
  verifiedLeftAlone: number;
  dryRun: boolean;
}

async function count(client: DbClient, extra: string): Promise<number> {
  const { rows } = await client.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM compatibility_records cr
      WHERE ${TRANSFERRED_PREDICATE} ${extra}`,
    [...TRANSFERRED_SOURCE_URLS],
  );
  return rows[0]?.n ?? 0;
}

/**
 * Report, and with `apply` also mark. The update only touches unmarked,
 * non-verified transferred rows, which is what makes it idempotent.
 */
export async function markTransferredFitments(
  client: DbClient,
  options: { apply: boolean },
): Promise<MarkingReport> {
  const report = async (markedNow: number): Promise<MarkingReport> => ({
    transferred: await count(client, `AND cr.verification_status <> 'verified'`),
    alreadyMarked: await count(
      client,
      `AND cr.verification_status <> 'verified' AND cr.is_reference_only`,
    ),
    markedNow,
    verifiedLeftAlone: await count(client, `AND cr.verification_status = 'verified'`),
    dryRun: !options.apply,
  });

  if (!options.apply) return report(0);

  await client.query('BEGIN');
  try {
    const before = await report(0);
    const updated = await client.query<{ id: string }>(
      `UPDATE compatibility_records cr
          SET is_reference_only = true, updated_at = now()
        WHERE NOT cr.is_reference_only
          AND cr.verification_status <> 'verified'
          AND ${TRANSFERRED_PREDICATE}
        RETURNING cr.id`,
      [...TRANSFERRED_SOURCE_URLS],
    );
    await client.query('COMMIT');
    return { ...before, markedNow: updated.rows.length };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export function parseArgs(argv: readonly string[]): { apply: boolean } {
  const unknown = argv.filter((arg) => arg !== '--apply' && arg !== '--dry-run');
  if (unknown.length) {
    throw new Error(
      `unknown argument(s): ${unknown.join(', ')} — usage: mark-transferred-fitments.ts [--dry-run | --apply]`,
    );
  }
  if (argv.includes('--apply') && argv.includes('--dry-run')) {
    throw new Error('--apply and --dry-run contradict each other; pick one');
  }
  return { apply: argv.includes('--apply') };
}

async function main(): Promise<void> {
  const { apply } = parseArgs(process.argv.slice(2));
  const client = await connect();
  try {
    const report = await markTransferredFitments(client, { apply });
    const feedTotal = Object.values(TRANSFERRED_FEED_CLAIMS).reduce((a, b) => a + b, 0);
    console.log(
      `transferred claims in feeds: ${feedTotal} ` +
        `(${TRANSFERRED_SOURCE_KEYS.map((k) => `${k} ${TRANSFERRED_FEED_CLAIMS[k]}`).join(', ')})`,
    );
    console.log(`transferred rows in compatibility_records (not verified): ${report.transferred}`);
    console.log(`already marked reference-only: ${report.alreadyMarked}`);
    console.log(`verified transferred rows left alone: ${report.verifiedLeftAlone}`);
    if (report.dryRun) {
      console.log(
        `dry-run: ${report.transferred - report.alreadyMarked} row(s) would be marked; ` +
          're-run with --apply to write',
      );
    } else {
      console.log(`marked reference-only now: ${report.markedNow}`);
    }
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
