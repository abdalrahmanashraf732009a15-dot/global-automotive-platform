/**
 * The credit that travels with a 3D model (order 068 §6, 18 Dec 2026).
 *
 * A licence that requires attribution is only honoured if the attribution is where the work
 * is, so the viewer renders this line beside the model itself, not only in the collapsed list
 * at the foot of the page. The text comes from the licence register the gate already reads
 * (`docs/licenses/3d-models.json`), so the credit on screen and the credit in the register are
 * the same record: a model cannot be shown with one credit and recorded with another.
 *
 * The register names the studio's own test models with hyphens (`test-sport-001`) while the
 * viewer selects them with underscores (`test_sport_001`), so ids are compared with the
 * separators removed.
 */
import register from '../../../../docs/licenses/3d-models.json' with { type: 'json' };

export type ModelCredit = {
  id: string;
  title: string;
  author: string;
  authorUrl: string | null;
  licence: string;
  licenceUrl: string | null;
  /** The register's own attribution text, for the long form (the credits list, the report). */
  attributionText: string;
};

type RegisterAsset = {
  id?: string;
  title?: string;
  author?: string;
  authorUrl?: string;
  license?: string;
  licenseType?: string;
  licenseUrl?: string;
  attributionText?: string;
};

const key = (id: string) => id.toLowerCase().replace(/[^a-z0-9]+/g, '');

const ASSETS = ((register as { assets?: RegisterAsset[] }).assets ?? []).filter(
  (a): a is RegisterAsset & { id: string } => typeof a.id === 'string',
);

/** The credit for a model id, or null when the register has no record for it. */
export function creditFor(modelId: string): ModelCredit | null {
  const asset = ASSETS.find((a) => key(a.id) === key(modelId));
  if (!asset) return null;
  return {
    id: asset.id,
    title: asset.title ?? asset.id,
    author: asset.author ?? 'unknown author',
    authorUrl: asset.authorUrl ?? null,
    licence: asset.licenseType ?? asset.license ?? 'no licence recorded',
    licenceUrl: asset.licenseUrl ?? null,
    attributionText:
      asset.attributionText ?? `${asset.title ?? asset.id} by ${asset.author ?? 'unknown author'}`,
  };
}

/** The short form the viewer shows beside the model: the work and the author. The licence
 * follows as its own element, because it is a link to the licence text and must not be
 * printed twice. */
export function creditLine(credit: ModelCredit): string {
  return `${credit.title} · ${credit.author}`;
}
