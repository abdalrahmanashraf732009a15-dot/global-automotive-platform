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
import catalogue from '../data/catalogue-3d.json' with { type: 'json' };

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

/* The catalogue the viewer offers, for the pages that show a car rather than a model id
   (the car page knows its make and model, not the studio's asset id). */
type CatalogueAsset = { id?: string; kind?: string; make?: string; model?: string };
const CATALOGUE = ((catalogue as { assets?: CatalogueAsset[] }).assets ?? []).filter(
  (a): a is CatalogueAsset & { id: string } => typeof a.id === 'string' && a.kind === 'vehicle',
);

/**
 * The credit for a car page, matched on make and model across the catalogue (order 073).
 *
 * A car page is about a make and a model, and the catalogue may carry more than one
 * generation of it — two Silverados, three Panameras — from different authors. A credit is
 * only shown when every matching record agrees on the author and the licence; a page that
 * would have to guess between two authors shows nothing and lets the studio, which knows
 * the exact model id, carry the credit.
 */
export function creditForCar(
  make: string | null | undefined,
  model: string | null | undefined,
): ModelCredit | null {
  if (!make || !model) return null;
  /* The catalogue's ids are `<make>-<model>--<generation>`, and not every record repeats
     its make and model as fields, so the id prefix is what decides the match. */
  const wanted = `${key(make)}${key(model)}`;
  const ids = CATALOGUE.filter((a) => key(a.id).startsWith(wanted)).map((a) => a.id);
  const credits = ids.map((id) => creditFor(id)).filter((c): c is ModelCredit => c !== null);
  const first = credits[0];
  if (!first) return null;
  const agree = credits.every((c) => c.author === first.author && c.licence === first.licence);
  return agree ? first : null;
}
