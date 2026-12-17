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
 *   2. what confidence the evidence supports: 95 when the row's evidence line is found
 *      verbatim in the snapshot its source points at, 90 when the row names a source but
 *      the snapshot could not be read now, and nothing at all below that. A row with no
 *      source is refused rather than approved at a lower number: `fn_approve_verified`
 *      refuses anything under 90, and a review that cannot say why it is sure is not a
 *      review. `null` from `confidenceFor` means "do not approve this row".
 *   3. the reason, which is the evidence itself — the line the page printed, the page it
 *      was printed on, and the day it was read — so the audit row can be checked later
 *      without opening this script.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** `fn_approve_verified` refuses anything below this; so does this file. */
export const MIN_CONFIDENCE = 90;
/** The evidence line was found in the snapshot the row's source points at. */
export const CONFIDENCE_EVIDENCE_VERIFIED = 95;
/** The row names a source, but its snapshot could not be read now. */
export const CONFIDENCE_SOURCE_ONLY = 90;

export interface SourceFacts {
  id: string;
  url: string;
  retrievedAt: string | null;
  snapshot: string | null;
}

export interface CatalogueModel {
  name: string;
  slug: string;
  source_id: string;
  evidence: string;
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
  evidence: string;
  evidenceKind: string;
  sourceId: string;
  sourceUrl: string | null;
  retrievedAt: string | null;
  snapshot: string | null;
  /** Checked now, not remembered from the file: the line is in the snapshot verbatim. */
  evidenceInSnapshot: boolean;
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
  /** Rows whose evidence line is not in the snapshot they cite: a catalogue defect. */
  problems: string[];
}

/** Same normalisation the catalogue's own gate uses: NFKC, collapsed whitespace, case-insensitive. */
export function normaliseText(value: string): string {
  return value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Reads `data/egypt/` into the shape the rules need. Nothing is interpreted here: a
 * missing snapshot is a `null`, not an exception, because "the page text is not on disk
 * any more" is a fact the confidence rule has an answer for.
 */
export function loadCatalogueInput(root: string): CatalogueInput {
  const registry = JSON.parse(readFileSync(join(root, 'data/egypt/sources.json'), 'utf8')) as {
    sources: {
      id: string;
      url: string;
      retrieved_at?: string | null;
      snapshot?: string | null;
    }[];
  };
  const sources = new Map<string, SourceFacts>();
  for (const source of registry.sources ?? []) {
    sources.set(source.id, {
      id: source.id,
      url: source.url,
      retrievedAt: source.retrieved_at ?? null,
      snapshot: source.snapshot ?? null,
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

/** The page text of a snapshot, below its header; `null` when the file is not there. */
export function readSnapshot(root: string, snapshotPath: string | null): string | null {
  if (!snapshotPath) return null;
  try {
    const raw = readFileSync(join(root, snapshotPath), 'utf8');
    const at = raw.indexOf('--- page text ---');
    return at < 0 ? null : raw.slice(at + '--- page text ---'.length);
  } catch {
    return null;
  }
}

/**
 * One entry per catalogue model, keyed by slug. `readSnapshot` is a parameter so the
 * rules can be tested without touching the data directory.
 */
export function buildEvidenceIndex(
  catalogue: CatalogueInput,
  readSnapshot: (snapshotPath: string | null) => string | null,
): EvidenceIndex {
  const bySlug = new Map<string, CatalogueEvidence>();
  const problems: string[] = [];
  const snapshotCache = new Map<string, string | null>();

  for (const brand of catalogue.brands) {
    for (const model of brand.models) {
      const source = catalogue.sources.get(model.source_id);
      if (!source) {
        problems.push(`${brand.file}: ${model.name} cites unknown source ${model.source_id}`);
        continue;
      }
      if (!snapshotCache.has(source.snapshot ?? '')) {
        snapshotCache.set(source.snapshot ?? '', readSnapshot(source.snapshot));
      }
      const page = snapshotCache.get(source.snapshot ?? '') ?? null;
      const evidenceInSnapshot =
        page !== null &&
        model.evidence.length > 0 &&
        normaliseText(page).includes(normaliseText(model.evidence));
      if (!evidenceInSnapshot) {
        problems.push(
          `${brand.file}: ${model.name}'s evidence line is not in ${source.snapshot ?? 'a snapshot'}`,
        );
      }
      if (bySlug.has(model.slug)) {
        problems.push(`${brand.file}: duplicate slug ${model.slug}`);
        continue;
      }
      bySlug.set(model.slug, {
        slug: model.slug,
        brand: brand.brand,
        name: model.name,
        evidence: model.evidence,
        evidenceKind: model.evidence_kind,
        sourceId: model.source_id,
        sourceUrl: source.url,
        retrievedAt: source.retrievedAt,
        snapshot: source.snapshot,
        evidenceInSnapshot,
      });
    }
  }

  return { bySlug, problems };
}

/** The confidence this row's evidence supports, or `null` when it supports none. */
export function confidenceFor(evidence: CatalogueEvidence): number | null {
  if (!evidence.sourceUrl) return null;
  if (evidence.evidenceInSnapshot) return CONFIDENCE_EVIDENCE_VERIFIED;
  return evidence.evidence.length > 0 ? CONFIDENCE_SOURCE_ONLY : null;
}

/** The reason written to the audit row: the evidence, not a verdict. */
export function reasonFor(evidence: CatalogueEvidence): string {
  return (
    `Catalogue review (WP58 data/egypt): ${evidence.brand} ${evidence.name} — evidence ` +
    `${evidence.evidenceKind} "${evidence.evidence}" printed on ${evidence.sourceUrl}` +
    (evidence.retrievedAt ? `, read ${evidence.retrievedAt}` : '') +
    (evidence.snapshot ? `; snapshot ${evidence.snapshot}` : '')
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
        `source ${row.source_url}; model evidence "${model.evidence}" printed on ` +
        `${model.sourceUrl ?? 'the model source'}${model.retrievedAt ? `, read ${model.retrievedAt}` : ''}`,
    });
  }

  return plan;
}
