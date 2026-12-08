import { createHash } from 'node:crypto';

/**
 * A batch of catalogue data, and the check that the tree still matches it.
 *
 * Phase 3 asks for a repeatable way to add cars: a clear mechanism for adding new batches,
 * with the data validated before it goes in. The row-level validation lives in the dataset
 * tools (tools/dataset: invariants, quality, dedupe, rowcounts) and runs in CI. This module
 * covers the step those tools cannot: proving that the files about to be imported are the
 * files that were reviewed.
 *
 * A manifest under data/batches/<id>.json lists every file of the batch with its sha256, its
 * make/model/market, the source urls and the retrieval date, and how many rows it holds.
 * `verifyBatch` re-reads the tree and refuses the batch if any of that no longer matches, so
 * a file edited after review cannot be imported without the manifest changing too, which is
 * the reviewable event.
 */

export type BatchFile = {
  /** Repo-relative path, e.g. data/vehicles/toyota/corolla.json */
  path: string;
  sha256: string;
  make: string;
  model: string;
  market: string;
  /** The date the page was read, ISO yyyy-mm-dd, as the dataset records it. */
  retrievedAt: string | null;
  /** Every source url the file cites. At least one. */
  sources: string[];
  rows: number;
};

export type BatchManifest = {
  id: string;
  description: string;
  createdAt: string;
  files: BatchFile[];
};

export type BatchProblem = {
  code:
    | 'manifest_empty'
    | 'file_missing'
    | 'file_changed'
    | 'file_unreadable'
    | 'row_count_changed'
    | 'source_missing'
    | 'retrieved_at_missing'
    | 'duplicate_path'
    | 'duplicate_identity'
    | 'unlisted_file';
  path?: string;
  detail: string;
};

export type BatchCheck = {
  ok: boolean;
  problems: BatchProblem[];
  totals: { files: number; rows: number };
};

export function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/** The hash that identifies the manifest's content, so a run can say exactly which manifest
 *  it applied. The id and description are excluded: renaming a batch does not change what
 *  data it holds. */
export function manifestSha256(manifest: BatchManifest): string {
  const material = manifest.files
    .map((f) =>
      [
        f.path,
        f.sha256,
        f.make,
        f.model,
        f.market,
        f.retrievedAt ?? '',
        [...f.sources].sort().join(','),
        String(f.rows),
      ].join('\u0001'),
    )
    .sort()
    .join('\u0002');
  return sha256(material);
}

type FileShape = {
  make?: string;
  model?: string;
  market?: string;
  sources?: { url?: string; retrieved_at?: string }[];
  variants?: unknown[];
};

/**
 * Re-reads every file of the batch through `read` (which returns the file's text, or null
 * when it does not exist) and reports every way the tree disagrees with the manifest.
 *
 * `expectPaths` is the set of files the caller is about to import: a file outside the batch
 * is a problem, because it would go in without having been reviewed with it.
 */
export function verifyBatch(
  manifest: BatchManifest,
  read: (path: string) => string | null,
  expectPaths?: string[],
): BatchCheck {
  const problems: BatchProblem[] = [];
  const seenPaths = new Set<string>();
  const seenIdentity = new Map<string, string>();
  let rows = 0;

  if (!manifest.files?.length) {
    problems.push({ code: 'manifest_empty', detail: 'the manifest lists no files' });
  }

  for (const file of manifest.files ?? []) {
    if (seenPaths.has(file.path)) {
      problems.push({
        code: 'duplicate_path',
        path: file.path,
        detail: 'the manifest lists this file twice',
      });
      continue;
    }
    seenPaths.add(file.path);

    const identity = [file.make, file.model, file.market]
      .map((v) => String(v).trim().toLowerCase())
      .join('|');
    const other = seenIdentity.get(identity);
    if (other) {
      problems.push({
        code: 'duplicate_identity',
        path: file.path,
        detail: `same make, model and market as ${other}: one file per car per market`,
      });
    } else {
      seenIdentity.set(identity, file.path);
    }

    if (!file.sources?.length) {
      problems.push({
        code: 'source_missing',
        path: file.path,
        detail: 'the manifest lists no source url, so the batch cannot be traced',
      });
    }
    if (!file.retrievedAt) {
      problems.push({
        code: 'retrieved_at_missing',
        path: file.path,
        detail: 'the manifest has no retrieval date for this file',
      });
    }

    const text = read(file.path);
    if (text === null) {
      problems.push({
        code: 'file_missing',
        path: file.path,
        detail: 'the file is not in the tree',
      });
      continue;
    }
    if (sha256(text) !== file.sha256) {
      problems.push({
        code: 'file_changed',
        path: file.path,
        detail:
          'the file changed after the manifest was written: regenerate the batch and review the diff',
      });
      continue;
    }

    let parsed: FileShape;
    try {
      parsed = JSON.parse(text) as FileShape;
    } catch (error) {
      problems.push({
        code: 'file_unreadable',
        path: file.path,
        detail: (error as Error).message,
      });
      continue;
    }

    const variants = Array.isArray(parsed.variants) ? parsed.variants.length : 0;
    if (variants !== file.rows) {
      problems.push({
        code: 'row_count_changed',
        path: file.path,
        detail: `the manifest says ${file.rows} rows, the file holds ${variants}`,
      });
    }
    rows += variants;

    // The manifest is not allowed to be more optimistic than the file: if the file cites a
    // source or a retrieval date the manifest does not carry, the trace is incomplete.
    const fileSources = (parsed.sources ?? []).map((s) => s?.url).filter((u): u is string => !!u);
    const missingSource = fileSources.find((u) => !file.sources.includes(u));
    if (missingSource) {
      problems.push({
        code: 'source_missing',
        path: file.path,
        detail: `the file cites ${missingSource}, which the manifest does not list`,
      });
    }
    const fileDate = (parsed.sources ?? [])[0]?.retrieved_at ?? null;
    if (fileDate && file.retrievedAt && fileDate !== file.retrievedAt) {
      problems.push({
        code: 'retrieved_at_missing',
        path: file.path,
        detail: `the file says it was read on ${fileDate}, the manifest says ${file.retrievedAt}`,
      });
    }
  }

  for (const path of expectPaths ?? []) {
    if (!seenPaths.has(path)) {
      problems.push({
        code: 'unlisted_file',
        path,
        detail: 'this file is not in the batch: add it to a manifest and review it there first',
      });
    }
  }

  return {
    ok: problems.length === 0,
    problems,
    totals: { files: manifest.files?.length ?? 0, rows },
  };
}
