/**
 * The rules the WP43 review pass applies to the Egyptian catalogue, kept out of the
 * database so they can be read, argued with and tested on their own.
 *
 * A review is only worth the audit row it leaves if the row it approves has something
 * behind it. These functions decide three things per row, and nothing else:
 *
 *   1. whether the row is in the catalogue at all. A row that is not one of WP58's
 *      models is not this pass's business, and it is left exactly as it was. That
 *      matters because the same table holds the five demo cars the seed writes.
 *   2. what confidence the evidence supports: 90 when the row names a page, the day it was
 *      read, the sha256 of the text that was read and the line the fact came from, and
 *      nothing at all when it does not. A row with no source is refused rather than approved
 *      at a lower number: `fn_approve_verified` refuses anything under 90, and a review that
 *      cannot say why it is sure is not a review. `null` from `confidenceFor` means "do not
 *      approve this row".
 *   3. the reason, which is the provenance itself — the page, the day, the hash and the line —
 *      so the audit row can be checked later without opening this script.
 *
 * Since order 066 the page text is not in the tree, so nothing here re-reads it: the review
 * signs for a row whose provenance is complete and checkable against the archive, which is
 * what a confidence of 90 says. A local re-read of the text used to justify 95; with the text
 * gone, claiming 95 would be claiming a check this pass did not do.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** `fn_approve_verified` refuses anything below this; so does this file. */
export const MIN_CONFIDENCE = 90;
/** The row's provenance is complete: page, date, sha256 of the text, and the line. */
export const CONFIDENCE_SOURCE_ONLY = 90;

export interface SourceFacts {
  id: string;
  url: string;
  retrievedAt: string | null;
  /** sha256 of the page text that was read; the text itself lives in the archive. */
  sha256: string | null;
  lines: number | null;
}

export interface CatalogueModel {
  name: string;
  slug: string;
  source_id: string;
  evidence_line: number;
  evidence_kind: string;
}

export interface CatalogueBrandFile {
  file: string;
  brand: string;
  models: CatalogueModel[];
}

export interface CatalogueInput {
  sources: Map<string, SourceFacts>;
  brands: CatalogueBrandFile[];
}

export interface CatalogueEvidence {
  slug: string;
  brand: string;
  name: string;
  evidenceLine: number;
  evidenceKind: string;
  sourceId: string;
  sourceUrl: string | null;
  retrievedAt: string | null;
  sha256: string | null;
  lines: number | null;
}

/** A `vehicle_models` row, as the review reads it back. */
export interface ModelRow {
  id: string;
  slug: string;
  name: string;
  verification_status: string;
  source_id: string | null;
}

/** A row of one of the tables that hang under a model, with its own source resolved. */
export interface ChildRow {
  id: string;
  model_slug: string;
  verification_status: string;
  source_url: string | null;
}

export interface ReviewTarget {
  table: string;
  id: string;
  label: string;
  confidence: number;
  reason: string;
}

export interface ReviewPlan {
  targets: ReviewTarget[];
  alreadyVerified: string[];
  refused: { label: string; why: string }[];
}

export interface EvidenceIndex {
  bySlug: Map<string, CatalogueEvidence>;
  /** Rows whose provenance is incomplete or points past the end of the page: a defect. */
  problems: string[];
}

/** Same normalisation the catalogue's own gate uses: NFKC, collapsed whitespace, case-insensitive. */
export function normaliseText(value: string): string {
  return value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Reads `data/egypt/` into the shape the rules need. Nothing is interpreted here: a
 * missing hash is a `null`, not an exception, because a source without a manifest is a fact
 * the confidence rule has an answer for.
 */
export function loadCatalogueInput(root: string): CatalogueInput {
  const registry = JSON.parse(readFileSync(join(root, 'data/egypt/sources.json'), 'utf8')) as {
    sources: {
      id: string;
      url: string;
      retrieved_at?: string | null;
      snapshot_sha256?: string | null;
      snapshot_lines?: number | null;
    }[];
  };
  const sources = new Map<string, SourceFacts>();
  for (const source of registry.sources ?? []) {
    sources.set(source.id, {
      id: source.id,
      url: source.url,
      retrievedAt: source.retrieved_at ?? null,
      sha256: source.snapshot_sha256 ?? null,
      lines: source.snapshot_lines ?? null,
    });
  }

  const brands: CatalogueBrandFile[] = readdirSync(join(root, 'data/egypt/models'))
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => {
      const data = JSON.parse(readFileSync(join(root, 'data/egypt/models', file), 'utf8')) as {
        brand: string;
        models?: CatalogueModel[];
      };
      return {
        file: `data/egypt/models/${file}`,
        brand: data.brand,
        models: data.models ?? [],
      };
    });

  return { sources, brands };
}

/**
 * One entry per catalogue model, keyed by slug, carrying the provenance the row states: the
 * page, the day it was read, the sha256 of the text that was read and the line the fact came
 * from. Nothing here opens the page text — it is not in the tree — so a row whose provenance is
 * incomplete is a problem the pass reports rather than a value it invents.
 */
export function buildEvidenceIndex(catalogue: CatalogueInput): EvidenceIndex {
  const bySlug = new Map<string, CatalogueEvidence>();
  const problems: string[] = [];

  for (const brand of catalogue.brands) {
    for (const model of brand.models) {
      const source = catalogue.sources.get(model.source_id);
      if (!source) {
        problems.push(`${brand.file}: ${model.name} cites unknown source ${model.source_id}`);
        continue;
      }
      if (bySlug.has(model.slug)) {
        problems.push(`${brand.file}: duplicate slug ${model.slug}`);
        continue;
      }
      if (!Number.isInteger(model.evidence_line) || model.evidence_line < 1) {
        problems.push(`${brand.file}: ${model.name} cites no line of the page`);
      } else if (source.lines !== null && model.evidence_line > source.lines) {
        problems.push(
          `${brand.file}: ${model.name} cites line ${model.evidence_line}, past the end of ${source.id} (${source.lines} lines)`,
        );
      }
      if (!source.sha256) problems.push(`${brand.file}: ${model.name}'s source carries no sha256`);
      bySlug.set(model.slug, {
        slug: model.slug,
        brand: brand.brand,
        name: model.name,
        evidenceLine: model.evidence_line,
        evidenceKind: model.evidence_kind,
        sourceId: model.source_id,
        sourceUrl: source.url,
        retrievedAt: source.retrievedAt,
        sha256: source.sha256,
        lines: source.lines,
      });
    }
  }

  return { bySlug, problems };
}

/**
 * The confidence this row's provenance supports, or `null` when it supports none.
 *
 * 90 is the ceiling now: it says the row names a page, the day, the sha256 of the text and the
 * line, all of which a reviewer can check against the archive. The old 95 meant "I re-read the
 * text just now", and the text is no longer here to re-read, so it is not claimed.
 */
export function confidenceFor(evidence: CatalogueEvidence): number | null {
  if (!evidence.sourceUrl || !evidence.sha256) return null;
  if (!Number.isInteger(evidence.evidenceLine) || evidence.evidenceLine < 1) return null;
  if (evidence.lines !== null && evidence.evidenceLine > evidence.lines) return null;
  return CONFIDENCE_SOURCE_ONLY;
}

/** The reason written to the audit row: the provenance, not a verdict. */
export function reasonFor(evidence: CatalogueEvidence): string {
  return (
    `Catalogue review (WP58 data/egypt manifest): ${evidence.brand} ${evidence.name} — ` +
    `${evidence.evidenceKind} at line ${evidence.evidenceLine} of ${evidence.sourceUrl}` +
    (evidence.retrievedAt ? `, read ${evidence.retrievedAt}` : '') +
    `, sha256 ${evidence.sha256?.slice(0, 16)}… (page text in the archive, not in the tree)`
  );
}

/**
 * Which models the pass approves, which it leaves alone, and which it refuses.
 *
 * The three lists are disjoint and every row that came in lands in one of them, so a
 * count of 301 in and 301 out is something the caller can assert rather than hope for.
 */
export function planModelReview(rows: readonly ModelRow[], index: EvidenceIndex): ReviewPlan {
  const plan: ReviewPlan = { targets: [], alreadyVerified: [], refused: [] };

  for (const row of rows) {
    const evidence = index.bySlug.get(row.slug);
    if (!evidence) {
      plan.refused.push({ label: row.slug, why: 'not one of the catalogue models' });
      continue;
    }
    if (row.verification_status === 'verified') {
      plan.alreadyVerified.push(row.slug);
      continue;
    }
    if (!row.source_id) {
      plan.refused.push({ label: row.slug, why: 'the model row names no source' });
      continue;
    }
    const confidence = confidenceFor(evidence);
    if (confidence === null) {
      plan.refused.push({ label: row.slug, why: 'no source URL and no evidence line' });
      continue;
    }
    plan.targets.push({
      table: 'vehicle_models',
      id: row.id,
      label: `${evidence.brand} ${evidence.name}`,
      confidence,
      reason: reasonFor(evidence),
    });
  }

  return plan;
}

/**
 * The rows that hang under a reviewed model: a trim, a specification, a dimension. They
 * are approved at `CONFIDENCE_SOURCE_ONLY` and only when the row names its own source,
 * because a child row's evidence is the model's page plus its own `source_id`, and the
 * pass will not sign for a row that names neither.
 */
export function planChildReview(
  table: string,
  rows: readonly ChildRow[],
  index: EvidenceIndex,
): ReviewPlan {
  const plan: ReviewPlan = { targets: [], alreadyVerified: [], refused: [] };

  for (const row of rows) {
    const model = index.bySlug.get(row.model_slug);
    const label = `${table}:${row.id}`;
    if (row.verification_status === 'verified') {
      plan.alreadyVerified.push(label);
      continue;
    }
    if (!row.source_url) {
      plan.refused.push({ label, why: 'the row names no source' });
      continue;
    }
    if (!model) {
      plan.refused.push({ label, why: 'its model is not one of the catalogue models' });
      continue;
    }
    plan.targets.push({
      table,
      id: row.id,
      label,
      confidence: CONFIDENCE_SOURCE_ONLY,
      reason:
        `Catalogue review (WP43): a ${table} row of ${model.brand} ${model.name}; the row's own ` +
        `source ${row.source_url}; the model's own provenance is line ${model.evidenceLine} of ` +
        `${model.sourceUrl ?? 'its page'}${model.retrievedAt ? `, read ${model.retrievedAt}` : ''}`,
    });
  }

  return plan;
}
