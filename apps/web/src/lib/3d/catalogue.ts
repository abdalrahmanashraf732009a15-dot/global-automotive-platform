/**
 * The 3D catalogue as the app reads it (phase 01).
 *
 * `data/models/catalogue.json` is written by `scripts/models/run-batch.mjs` and checked by
 * `scripts/models/validate-catalogue.mjs`. The app must not re-decide what a catalogue row
 * means: it reads the file, keeps the rows the gate marked `accepted`, and hands the page the
 * LOD URLs the row already carries. A row that is `pending-review` or `rejected` never reaches
 * a visitor through this module.
 *
 * Only public fields leave here: no local paths, no rejection reasons, no review internals.
 * The model's author, source page and attribution travel with it, because the licence the
 * rows carry (CC-BY-4.0) requires the credit to be shown beside the model.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export interface CatalogueModel {
  id: string;
  title: string;
  author: string;
  authorUrl: string | null;
  sourceUrl: string;
  licence: { type: string; url: string };
  attribution: string | null;
  score: number;
  interior: 'present' | 'absent' | 'unknown';
  triangles: number;
  bytes: number;
  /** Display copies, smallest last. `high` is what the viewer loads first. */
  lods: { high: string; medium: string; low: string };
}

interface Row {
  id: string;
  title: string;
  author: string;
  author_url?: string | null;
  source_url: string;
  license_type: string;
  license_url: string;
  attribution?: string | null;
  score: number;
  interior?: string;
  status: string;
  file?: {
    url?: string;
    bytes?: number;
    triangles?: number;
    lods?: Record<string, { url?: string }>;
  };
}

/** Where the committed catalogue lives, from the web app or from the repo root. */
function cataloguePath(): string | null {
  const candidates = [
    join(process.cwd(), '..', '..', 'data', 'models', 'catalogue.json'),
    join(process.cwd(), 'data', 'models', 'catalogue.json'),
  ];
  return candidates.find((path) => existsSync(path)) ?? null;
}

export function acceptedCatalogueModels(): CatalogueModel[] {
  const path = cataloguePath();
  if (!path) return [];
  let rows: Row[] = [];
  try {
    rows = (JSON.parse(readFileSync(path, 'utf8')).models ?? []) as Row[];
  } catch {
    /* A catalogue that cannot be parsed is an empty catalogue, not a crash: the page shows
       its "no 3D model yet" state and the gate is what reports the fault. */
    return [];
  }
  return rows
    .filter((row) => row.status === 'accepted' && row.file?.lods?.high?.url)
    .map((row) => ({
      id: row.id,
      title: row.title,
      author: row.author,
      authorUrl: row.author_url ?? null,
      sourceUrl: row.source_url,
      licence: { type: row.license_type, url: row.license_url },
      attribution: row.attribution ?? null,
      score: row.score,
      interior: (row.interior as CatalogueModel['interior']) ?? 'unknown',
      triangles: row.file?.triangles ?? 0,
      bytes: row.file?.bytes ?? 0,
      lods: {
        high: row.file?.lods?.high?.url ?? '',
        medium: row.file?.lods?.medium?.url ?? '',
        low: row.file?.lods?.low?.url ?? '',
      },
    }));
}
