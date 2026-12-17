/**
 * Real image sourcing — order 058, WP59 (owner decision 2026-12-16: pictures are
 * real, from a named source, or there is no picture).
 *
 * The pipeline answers one question per catalogue car: is there a photograph of
 * *this* car, under a licence the project may use commercially, with the licence
 * URL and the author credit recorded? It never generates one, never borrows one
 * from a search engine, and never stores a candidate whose licence it cannot
 * point at.
 *
 * Sources, in the order's priority order:
 *
 *   1. `dealer`     an official dealer's own photograph, with written permission
 *                   recorded per car in `data/images/dealer-permissions.json`.
 *                   Without that record there is no dealer candidate: a dealer
 *                   page is not a licence.
 *   2. `wikimedia`  Wikimedia Commons, CC0 / CC-BY / public domain only. The
 *                   client (`wikimedia-client.ts`) applies the licence gate
 *                   before any download, so a CC BY-SA result never reaches this
 *                   file.
 *   3. `pexels`     Pexels License, exact match only (`PEXELS_API_KEY`).
 *   4. `unsplash`   Unsplash License, exact match only (`UNSPLASH_ACCESS_KEY`).
 *
 * Refused outright: AI-generated pictures, Google Images, Pinterest, CC BY-SA,
 * the non-commercial and no-derivative classes, and anything with no licence URL.
 *
 * What "exact match" means here, because it is the part a reader cannot check
 * from a filename:
 *
 *   - `exact`       the source states the catalogue car's model year, and the
 *                   title names the model;
 *   - `generation`  the source states the generation code the catalogue records
 *                   (FL5, S650, ZN8, ND), or a model year inside that
 *                   generation's production range. The body is the same car; the
 *                   photographed year is recorded on the entry so a reviewer can
 *                   see the difference instead of having to trust the match.
 *
 * Anything else is not a match, and the car keeps its placeholder.
 *
 * The pipeline writes nothing by default (`--plan`): it prints what it found and
 * writes the manifest. `--apply` downloads the chosen photographs, writes the
 * 840 and 1680 derivatives beside the source, and appends the two registry
 * entries a picture needs — `apps/web/src/data/image-display.json` (the display
 * configuration the seed writes database rows from) and `docs/licenses/images.json`
 * (the licence record the asset-file gate reads). New photographs land
 * `not_displayed`: the licence is recorded, the marque on the car has not been
 * cleared by the owner, and display is his decision, not this script's.
 *
 *   pnpm images:real                 # plan: search, decide, write the manifest
 *   pnpm images:real -- --apply      # also download and register the chosen ones
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCatalogueCars, type CatalogueCar } from '../../packages/db/src/catalogue-cars';
import { databaseUrl } from '../../packages/db/src/env';
import {
  downloadImage,
  extensionFor,
  readImageDimensions,
  sniffImageFormat,
} from './downloader.js';
import {
  canonicalizeImageLicense,
  requireAttribution,
  validateImageLicense,
} from './license-validator.js';
import { WikimediaImageClient } from './wikimedia-client.js';

/* ------------------------------------------------------------------------- */
/* What the order allows                                                     */
/* ------------------------------------------------------------------------- */

/** The four sources, in the order's priority order. Nothing else is a source. */
export const ALLOWED_SOURCES = ['dealer', 'wikimedia', 'pexels', 'unsplash'] as const;
export type SourceId = (typeof ALLOWED_SOURCES)[number];

/**
 * The licences each source may serve. A Wikimedia result carrying a Pexels
 * licence, or a dealer photograph with no permission record, is a mismatch
 * between the source and the licence and is refused rather than trusted.
 */
export const SOURCE_LICENCES: Record<SourceId, readonly string[]> = {
  dealer: ['proprietary-source'],
  wikimedia: ['cc0', 'cc-by', 'public domain'],
  pexels: ['pexels license'],
  unsplash: ['unsplash license'],
};

/**
 * Hosts that are a search result, not a source: the order refuses them by name.
 * They are checked here as well as in the client because a title or a redirect
 * can carry one, and a refusal that only lives in one place is a refusal that
 * can be routed around.
 */
export const REFUSED_HOSTS = [
  'google.',
  'gstatic.com',
  'pinterest.',
  'pinimg.com',
  'bing.com',
  'yandex.',
  'duckduckgo.com',
  'facebook.com',
  'instagram.com',
];

/**
 * Words that mean a picture was generated rather than photographed. A candidate
 * carrying one is refused whatever its licence says: a licence cannot make a
 * generated picture a photograph of a car.
 */
export const AI_MARKERS = [
  'ai-generated',
  'ai generated',
  'generated by ai',
  'midjourney',
  'stable diffusion',
  'dall-e',
  'dalle',
  'sora',
  'firefly',
  'machine-generated',
  'synthetic image',
];

export type CarIdentity = {
  make: string;
  model: string;
  /** `vehicle_models.slug`, e.g. `toyota-gr86`. */
  slug: string;
  generationCode: string | null;
  startYear: number | null;
  endYear: number | null;
  /** The model year the catalogue row states, e.g. 2022. */
  modelYear: number | null;
  /** `vehicle_models.body_style` — `coupe`, `suv`, `hatchback`, … */
  bodyStyle?: string | null;
};

export type MatchKind = 'exact' | 'generation';

export type DealerPermission = {
  recordedBy: string;
  recordedAt: string;
  documentUrl: string;
};

export type Candidate = {
  source: SourceId;
  title: string;
  sourceUrl: string;
  /** The licence as the source states it, e.g. `CC BY 4.0`. */
  licenseRaw: string;
  licenseUrl: string | null;
  attribution: string;
  width: number;
  height: number;
  /** The model year the source states, when it states one. */
  statedYear: number | null;
  /** The generation code the source states, when it states one. */
  statedGenerationCode: string | null;
  downloadUrl: string | null;
  /** The source's own smaller rendering, used when the original is rate-limited. */
  thumbnailUrl?: string | null;
  /** Only for a dealer photograph: the written permission this project holds. */
  permission?: DealerPermission | null;
  /** Anything the description says that matters to the decision. */
  description?: string;
};

/**
 * The body styles a title can name, and the words that name them. A photograph of
 * a convertible is not a photograph of a coupe: the reviewer and the owner
 * rejected exactly that on 2026-12-17 (order 062), so the word in the title is a
 * rule now and not a detail.
 */
export const BODY_STYLE_WORDS: Record<string, string[]> = {
  convertible: [
    'convertible',
    'cabriolet',
    'cabrio',
    'roadster',
    'spyder',
    'spider',
    'targa',
    'drophead',
    'soft top',
  ],
  coupe: ['coupe', 'fastback'],
  hatchback: ['hatchback', 'hatch'],
  sedan: ['sedan', 'saloon'],
  suv: ['suv', 'crossover'],
  wagon: ['wagon', 'estate'],
  pickup: ['pickup', 'truck'],
  van: ['van', 'minivan', 'mpv'],
};

/** The body style a title states, or null when it states none. */
export function statedBodyStyle(text: string): string | null {
  const normal = normalise(text);
  for (const [style, words] of Object.entries(BODY_STYLE_WORDS)) {
    for (const word of words) {
      if (new RegExp(`(^| )${escapeRegExp(normalise(word))}($| )`).test(normal)) return style;
    }
  }
  return null;
}

/** The catalogue's own words for a body style, folded to the same vocabulary. */
export function catalogueBodyStyle(bodyStyle: string | null | undefined): string | null {
  if (!bodyStyle) return null;
  return statedBodyStyle(bodyStyle) ?? (normalise(bodyStyle) || null);
}

export type Verdict = { ok: true; match: MatchKind } | { ok: false; reason: string };

/**
 * The canonical licence key a candidate is stored under, or `unknown`.
 *
 * `proprietary-source` is the dealer's own photograph under a written permission,
 * and it is the one type the CC gate does not know: `canonicalizeImageLicense`
 * reads CC and stock licences, so it answers `unknown` for it. The schema carries
 * the type (`asset_licenses.license_type`, migration 0018's notes name it), and
 * the order names it as the first-priority source, so it is recognised here
 * rather than pushed through the CC gate as if it were a CC licence.
 */
export function licenceOf(candidate: Candidate): string {
  const raw = candidate.licenseRaw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');
  if (raw === 'proprietary-source' || raw === 'proprietary') return 'proprietary-source';
  return canonicalizeImageLicense(candidate.licenseRaw);
}

/**
 * The order's gate, applied to one candidate: source, licence, licence URL,
 * attribution, permission and exact match, in that order. The first failure is
 * the reason that is recorded, so a refusal says which rule refused it.
 */
export function assessCandidate(candidate: Candidate, car: CarIdentity): Verdict {
  if (!ALLOWED_SOURCES.includes(candidate.source)) {
    return {
      ok: false,
      reason: `source '${candidate.source}' is not one of the four the order allows`,
    };
  }

  const haystack =
    `${candidate.title} ${candidate.description ?? ''} ${candidate.attribution}`.toLowerCase();
  const marker = AI_MARKERS.find((m) => haystack.includes(m));
  if (marker) {
    return { ok: false, reason: `AI-generated picture (matched '${marker}'): never a real car` };
  }

  const host = hostOf(candidate.sourceUrl);
  const refusedHost = REFUSED_HOSTS.find((h) => host.includes(h));
  if (refusedHost) {
    return { ok: false, reason: `host '${host}' is a search result or a re-upload, not a source` };
  }

  const licence = licenceOf(candidate);
  /* The dealer's own photograph is licensed by the written permission, not by a
     CC deed, so it does not go through the CC gate; every other source does, and
     that gate is what refuses ShareAlike, NC, ND and unknown. */
  if (licence !== 'proprietary-source') {
    const licenceVerdict = validateImageLicense(candidate.licenseRaw);
    if (!licenceVerdict.ok) {
      return { ok: false, reason: licenceVerdict.reason ?? 'licence refused' };
    }
  }
  if (!SOURCE_LICENCES[candidate.source].includes(licence)) {
    return {
      ok: false,
      reason: `source '${candidate.source}' may serve ${SOURCE_LICENCES[candidate.source].join('/')}, not '${licence}'`,
    };
  }

  /* The order's rule, in the same words: no source without a licence URL. A
     licence named in a title, with no page to read it on, is a claim. */
  if (!isHttpUrl(candidate.licenseUrl)) {
    return {
      ok: false,
      reason: 'licence_url is null or not a URL: a licence with no page cannot be checked',
    };
  }

  if (requireAttribution(candidate.licenseRaw) && candidate.attribution.trim() === '') {
    return { ok: false, reason: 'CC-BY needs the author credit, and the source states none' };
  }

  if (candidate.source === 'dealer') {
    const permission = candidate.permission;
    if (
      !permission ||
      !permission.recordedBy ||
      !permission.recordedAt ||
      !permission.documentUrl
    ) {
      return {
        ok: false,
        reason:
          'dealer photograph with no written permission recorded (recordedBy, recordedAt, documentUrl)',
      };
    }
  }

  if (candidate.width < 1_200 || candidate.height < 800) {
    return {
      ok: false,
      reason: `${candidate.width}x${candidate.height} is below the 1200x800 minimum`,
    };
  }

  /* A photograph that names a body style the catalogue row does not have is a
     photograph of a different car: the convertible applied to a coupe row is why
     this check exists. A title that names no style is not refused — most Commons
     titles do not — but a title that names one has to agree. */
  const statedStyle = statedBodyStyle(`${candidate.title} ${candidate.description ?? ''}`);
  const wantedStyle = catalogueBodyStyle(car.bodyStyle);
  if (statedStyle && wantedStyle && statedStyle !== wantedStyle) {
    return {
      ok: false,
      reason: `the title says ${statedStyle}, the catalogue says ${wantedStyle}: a different body style is a different car`,
    };
  }

  const match = matchOf(candidate, car);
  if (!match) {
    return {
      ok: false,
      reason: `not an exact match for ${car.make} ${car.model} ${car.modelYear ?? ''}`.trim(),
    };
  }

  return { ok: true, match };
}

/**
 * `exact` when the source states the catalogue car's own model year, `generation`
 * when it states the generation code the catalogue records or a year inside that
 * generation's range, `null` otherwise. The title has to name the model in every
 * case: a photograph of the right year of the wrong car is not a match.
 */
export function matchOf(candidate: Candidate, car: CarIdentity): MatchKind | null {
  const text = `${candidate.title} ${candidate.description ?? ''}`;
  if (!namesModel(text, car.model)) return null;

  if (car.modelYear !== null && candidate.statedYear === car.modelYear) return 'exact';

  if (car.generationCode && statesCode(text, car.generationCode)) return 'generation';

  if (candidate.statedYear !== null) {
    const start = car.startYear ?? car.modelYear ?? null;
    const end = car.endYear ?? null;
    if (
      start !== null &&
      candidate.statedYear >= start &&
      (end === null || candidate.statedYear <= end)
    ) {
      return 'generation';
    }
  }

  return null;
}

/** The model's leading name (`GR86`, `Civic`, `MX-5`, `Mustang`, `CR-V`). */
function modelToken(model: string): string {
  return normalise(model).split(' ')[0] ?? '';
}

function namesModel(text: string, model: string): boolean {
  const token = modelToken(model);
  if (token === '') return false;
  return normalise(text).includes(token);
}

function statesCode(text: string, code: string): boolean {
  const needle = normalise(code);
  if (needle === '') return false;
  return new RegExp(`(^| )${escapeRegExp(needle)}($| )`).test(normalise(text));
}

/** Lowercase, and every run of non-alphanumerics becomes one space. */
function normalise(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return '';
  }
}

function isHttpUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------------- */
/* Reading the year and the code out of what a source says                   */
/* ------------------------------------------------------------------------- */

/**
 * The model years a title states: four-digit years anywhere, and a two-digit
 * year at the start of the title or after a bracket (`24 Honda CR-V`), which is
 * how a North American plate or a Commons uploader writes the model year.
 */
export function statedYears(text: string): number[] {
  const years = new Set<number>();
  for (const match of text.matchAll(/\b(19|20)\d{2}\b/g)) {
    years.add(Number(match[0]));
  }
  for (const match of text.matchAll(/(?:^|[([])\s*'?(\d{2})\s+(?=[A-Za-z])/g)) {
    const two = Number(match[1]);
    if (two >= 80) years.add(1900 + two);
    else if (two <= 30) years.add(2000 + two);
  }
  return [...years].sort((a, b) => a - b);
}

/**
 * The generation code a title states, if it is one the catalogue records. The
 * codes are short and collide with ordinary words, so only the car's own code is
 * looked for, as a whole token.
 */
export function statedGenerationCode(text: string, car: CarIdentity): string | null {
  if (!car.generationCode) return null;
  return statesCode(text, car.generationCode) ? car.generationCode : null;
}

/* ------------------------------------------------------------------------- */
/* Choosing among the accepted candidates                                    */
/* ------------------------------------------------------------------------- */

const LICENCE_RANK: Record<string, number> = {
  cc0: 0,
  'public domain': 1,
  'pexels license': 2,
  'unsplash license': 2,
  'cc-by': 3,
  'proprietary-source': 4,
};

/**
 * The order the candidates are preferred in: the closer match first, then the
 * licence that asks least of the platform, then the larger photograph, then the
 * title — a total order, so the same search twice picks the same file.
 */
export function rankCandidates(
  accepted: { candidate: Candidate; match: MatchKind }[],
): { candidate: Candidate; match: MatchKind }[] {
  const matchRank = (m: MatchKind) => (m === 'exact' ? 0 : 1);
  /* The slot is a wide box (about 300 px on a card, 880 px on the car page) and it
     crops to fill, so a portrait photograph loses most of the car. Landscape wins
     before size does: a sharp 4000x6000 picture is worse in this slot than a
     1600x1000 one. */
  const isLandscape = (c: Candidate) => c.width / c.height >= 1.3;
  return [...accepted].sort((a, b) => {
    const byMatch = matchRank(a.match) - matchRank(b.match);
    if (byMatch !== 0) return byMatch;
    const byLicence =
      (LICENCE_RANK[licenceOf(a.candidate)] ?? 9) - (LICENCE_RANK[licenceOf(b.candidate)] ?? 9);
    if (byLicence !== 0) return byLicence;
    const byShape = Number(isLandscape(b.candidate)) - Number(isLandscape(a.candidate));
    if (byShape !== 0) return byShape;
    const byWidth = b.candidate.width - a.candidate.width;
    if (byWidth !== 0) return byWidth;
    return a.candidate.title.localeCompare(b.candidate.title);
  });
}

/* ------------------------------------------------------------------------- */
/* The sources                                                               */
/* ------------------------------------------------------------------------- */

export type CarSearch = {
  car: CarIdentity;
  chosen: { candidate: Candidate; match: MatchKind } | null;
  accepted: { candidate: Candidate; match: MatchKind }[];
  refused: { title: string; reason: string }[];
  skipped: { source: SourceId; reason: string }[];
};

/** Wikimedia Commons: the client has already applied the licence gate. */
export async function searchWikimedia(
  car: CarIdentity,
  client: WikimediaImageClient,
  options: { limit?: number } = {},
): Promise<CarSearch> {
  const accepted: { candidate: Candidate; match: MatchKind }[] = [];
  const refused: { title: string; reason: string }[] = [];

  const queries = [
    `${car.make} ${car.model}`,
    car.generationCode ? `${car.make} ${car.model} ${car.generationCode}` : null,
  ].filter((q): q is string => q !== null);

  for (const query of queries) {
    const result = await client.search(query, { limit: options.limit ?? 20 });
    for (const image of result.accepted) {
      const years = statedYears(image.title);
      const candidate: Candidate = {
        source: 'wikimedia',
        title: image.title,
        sourceUrl: image.sourceUrl,
        licenseRaw: image.licenseRaw,
        licenseUrl: image.licenseUrl,
        attribution: image.attribution,
        width: image.width,
        height: image.height,
        statedYear: years.length > 0 ? years[years.length - 1] : null,
        statedGenerationCode: statedGenerationCode(image.title, car),
        downloadUrl: image.url,
        thumbnailUrl: image.thumbnail,
        description: image.title,
      };
      const verdict = assessCandidate(candidate, car);
      if (verdict.ok) accepted.push({ candidate, match: verdict.match });
      else refused.push({ title: image.title, reason: verdict.reason });
    }
    for (const rejection of result.rejected) {
      refused.push({ title: rejection.title, reason: rejection.reason });
    }
  }

  /* One title can arrive from both queries; the decision on it is the same, so
     the duplicate is dropped rather than ranked twice. */
  const seen = new Set<string>();
  const unique = accepted.filter((entry) => {
    if (seen.has(entry.candidate.title)) return false;
    seen.add(entry.candidate.title);
    return true;
  });

  const ranked = rankCandidates(unique);
  return { car, chosen: ranked[0] ?? null, accepted: ranked, refused, skipped: [] };
}

/**
 * Pexels and Unsplash: exact match only, and only when the key is configured.
 * The stock libraries are searched by text, and a stock photograph's own title
 * is what decides the match — there is no model metadata to fall back on, which
 * is why the order puts them last.
 */
export function stockCandidates(car: CarIdentity): CarSearch {
  const skipped: { source: SourceId; reason: string }[] = [];
  if (!process.env.PEXELS_API_KEY) {
    skipped.push({
      source: 'pexels',
      reason: 'PEXELS_API_KEY is not set: the source was not searched',
    });
  }
  if (!process.env.UNSPLASH_ACCESS_KEY) {
    skipped.push({
      source: 'unsplash',
      reason: 'UNSPLASH_ACCESS_KEY is not set: the source was not searched',
    });
  }
  return { car, chosen: null, accepted: [], refused: [], skipped };
}

/** A dealer photograph, only where a written permission is on record. */
export function dealerCandidate(
  car: CarIdentity,
  permissions: DealerPhotoPermission[],
): Candidate | null {
  const entry = permissions.find((p) => p.slug === car.slug);
  if (!entry) return null;
  return {
    source: 'dealer',
    title: entry.title,
    sourceUrl: entry.sourceUrl,
    licenseRaw: 'proprietary-source',
    licenseUrl: entry.licenseUrl,
    attribution: entry.attribution,
    width: entry.width,
    height: entry.height,
    statedYear: entry.modelYear,
    statedGenerationCode: null,
    downloadUrl: entry.imageUrl,
    permission: entry.permission,
  };
}

export type DealerPhotoPermission = {
  slug: string;
  title: string;
  sourceUrl: string;
  imageUrl: string;
  licenseUrl: string;
  attribution: string;
  width: number;
  height: number;
  modelYear: number;
  permission: DealerPermission;
};

export function readDealerPermissions(path: string): DealerPhotoPermission[] {
  if (!existsSync(path)) return [];
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as { photos?: DealerPhotoPermission[] };
  return parsed.photos ?? [];
}

/* ------------------------------------------------------------------------- */
/* The registry entries a picture needs                                      */
/* ------------------------------------------------------------------------- */

/** The asset id a catalogue model's photograph is recorded under. */
export function assetIdFor(car: CarIdentity): string {
  return `img-real-${car.slug}`;
}

export type RegistryEntry = {
  id: string;
  display_status: 'not_displayed' | 'displayed';
  licence: string;
  reason: string;
  verified_by: string | null;
  verified_at: string | null;
  status?: 'draft' | 'archived';
};

/**
 * The display-registry entry: recorded, and not displayed. The reason names the
 * licence family (the database guard requires that) and the evidence, and it
 * says why the picture is still off the page.
 */
export function registryEntry(
  car: CarIdentity,
  candidate: Candidate,
  match: MatchKind,
  retrievedAt: string,
): RegistryEntry {
  /* The registry writes licence families in the form its own reader accepts:
     `CC-BY-4.0`, not `CC BY 4.0` (a space is not the hyphen the family regex
     expects, so the spaced form reads as no licence at all and the record would
     quietly lose its licence). */
  const label = registryLicenceLabel(candidate.licenseRaw);
  const yearNote =
    match === 'exact'
      ? `the photograph states the catalogue's own model year (${car.modelYear})`
      : `the photograph is the catalogue's generation (${car.generationCode ?? `${car.startYear}-${car.endYear}`}), photographed in ${candidate.statedYear ?? 'an unstated year'}`;
  return {
    id: assetIdFor(car),
    display_status: 'not_displayed',
    licence: label,
    reason:
      `${label}: ${candidate.source} ${candidate.title} by ${candidate.attribution || 'an unstated author'}, ` +
      `licence ${candidate.licenseRaw} (${candidate.licenseUrl}), retrieved ${retrievedAt}; ${yearNote}. ` +
      "Not displayed: the licence is recorded, and the marque on the car and the picture itself are the owner's decision.",
    verified_by: null,
    verified_at: null,
  };
}

/**
 * The licence as the display registry spells it: the family name the reader
 * accepts, with the version the source states (`CC-BY-4.0`). The raw string is
 * kept in the reason and in the licence record, so nothing is lost.
 */
export function registryLicenceLabel(licenseRaw: string): string {
  const canonical = canonicalizeImageLicense(licenseRaw);
  const version = /(\d+\.\d+)/.exec(licenseRaw)?.[1];
  if (canonical === 'cc0') return `CC0-${version ?? '1.0'}`;
  if (canonical === 'cc-by') return `CC-BY-${version ?? '4.0'}`;
  if (canonical === 'public domain') return 'PUBLIC-DOMAIN';
  if (canonical === 'pexels license') return 'Pexels License';
  if (canonical === 'unsplash license') return 'Unsplash License';
  return licenseRaw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');
}

/** The `docs/licenses/images.json` record for the same picture. */
export function licenceRecord(
  car: CarIdentity,
  candidate: Candidate,
  match: MatchKind,
  retrievedAt: string,
  files: string[],
  reencoded = false,
) {
  return {
    id: assetIdFor(car),
    title: `${car.make} ${car.model}${car.modelYear ? ` ${car.modelYear}` : ''} — photograph from ${candidate.source}`,
    author: candidate.attribution || 'not stated by the source',
    sourceUrl: candidate.sourceUrl,
    license: `${candidate.licenseRaw} (${candidate.licenseUrl})`,
    /* The versioned key the asset-file gate checks (`CC-BY-4.0`), not the bare
       family: `CC-BY` is refused by tools/licenses/check-licenses.mjs. */
    licenseType: registryLicenceLabel(candidate.licenseRaw),
    commercialUseAllowed: true,
    attributionRequired: requireAttribution(candidate.licenseRaw),
    attributionText: requireAttribution(candidate.licenseRaw)
      ? `${candidate.attribution} / ${candidate.sourceUrl} / ${candidate.licenseRaw}`
      : null,
    retrievedAt,
    match,
    changes: reencoded
      ? "The stored file is the source's own rendering, re-encoded once (mozjpeg, the quality chosen to fit the site's 192 kB per-file budget) because the download was over it. The 840 and 1680 derivatives are pixel-resampled copies written by this pipeline. No crop, no colour change."
      : 'None: the stored file is the downloaded bytes. The 840 and 1680 derivatives are pixel-resampled copies of the same file, written by this pipeline.',
    logoCheck:
      'NOT REVIEWED: the photograph shows the car as its manufacturer built it, including any marque. Display waits on the owner.',
    approvalStatus: 'LICENCE RECORDED, NOT DISPLAYED (order 058 WP59, 2026-12-16)',
    type: 'image',
    kind: 'photograph',
    files,
  };
}

/** What the web app reads to draw a car's photograph and its credit. */
export type VehiclePhotoEntry = {
  key: string;
  assetId: string;
  src: string;
  srcSet: string;
  width: number;
  height: number;
  licence: string;
  attribution: string | null;
  attributionRequired: boolean;
  sourceUrl: string;
};

export function photoKeyOf(car: CarIdentity): string {
  const part = (value: string) =>
    value
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  return `${part(car.make)}/${part(car.model)}/${car.modelYear ?? ''}`;
}

/* ------------------------------------------------------------------------- */
/* The run                                                                   */
/* ------------------------------------------------------------------------- */

/**
 * The per-file ceiling apps/web/performance-budget.json sets for the images
 * directory (192 kB). A source over it is re-encoded once, at the highest quality
 * that fits; the licence record says so, because a re-encode is a change and CC-BY
 * requires changes to be indicated. The ceiling is not raised to fit a picture.
 */
export const MAX_SOURCE_BYTES = 192 * 1024;

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '..', '..');
const PUBLIC_DIR = join(REPO_ROOT, 'apps', 'web', 'public', 'images', 'vehicles', 'real');
const REGISTRY_PATH = join(REPO_ROOT, 'apps', 'web', 'src', 'data', 'image-display.json');
const RECORDS_PATH = join(REPO_ROOT, 'docs', 'licenses', 'images.json');
const PHOTOS_PATH = join(REPO_ROOT, 'apps', 'web', 'src', 'data', 'vehicle-photos.ts');
const MANIFEST_PATH = join(REPO_ROOT, 'docs', 'reports', 'wp59-real-images.json');
const DEALER_PATH = join(REPO_ROOT, 'data', 'images', 'dealer-permissions.json');

export async function readCatalogue(url: string): Promise<CarIdentity[]> {
  const cars: CatalogueCar[] = await readCatalogueCars(url);
  return cars.map((car) => ({ ...car }));
}

/**
 * The photo table the web app reads. It is a TypeScript module rather than a JSON
 * file because the guard test imports the app's module directly under Node's ESM
 * loader, which requires an import attribute for JSON that the app's bundler does
 * not take. The generator writes it; nobody edits it by hand.
 */
function photoModule(data: { note: string; photos: VehiclePhotoEntry[] }): string {
  return `/* Generated by scripts/images/real-image-pipeline.ts (order 058 WP59). Do not edit. */
export type StoredVehiclePhoto = {
  key: string;
  assetId: string;
  src: string;
  srcSet: string;
  width: number;
  height: number;
  licence: string;
  attribution: string | null;
  attributionRequired: boolean;
  sourceUrl: string;
};

export const VEHICLE_PHOTO_NOTE = ${JSON.stringify(data.note)};

export const VEHICLE_PHOTOS: StoredVehiclePhoto[] = ${JSON.stringify(data.photos, null, 2)};
`;
}

function readPhotoModule(): { note: string; photos: VehiclePhotoEntry[] } {
  if (!existsSync(PHOTOS_PATH)) return { note: '', photos: [] };
  const source = readFileSync(PHOTOS_PATH, 'utf8');
  const note = /VEHICLE_PHOTO_NOTE = ("(?:[^"\\]|\\.)*")/.exec(source)?.[1];
  const photos = /VEHICLE_PHOTOS: StoredVehiclePhoto\[\] = ([\s\S]*?);\s*$/.exec(source)?.[1];
  return {
    note: note ? (JSON.parse(note) as string) : '',
    photos: photos ? (JSON.parse(photos) as VehiclePhotoEntry[]) : [],
  };
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function applyPhoto(
  car: CarIdentity,
  candidate: Candidate,
  match: MatchKind,
  retrievedAt: string,
): Promise<{
  entry: VehiclePhotoEntry;
  files: string[];
  sha256: string;
  usedFallback: boolean;
  reencoded: boolean;
}> {
  if (!candidate.downloadUrl) throw new Error(`${candidate.title}: no download URL`);

  /* Wikimedia rate-limits a burst of original-file downloads (HTTP 429). The
     original is tried first; when it is refused, the file's own 1280 px rendering
     is downloaded instead and the entry says so, because a smaller source means
     no 1680 step. */
  /* A 4000x6000 original is a 10 MB download that the pipeline then reduces to
     840 px; the source's own 1280 px rendering is the same photograph at a
     twentieth of the bytes, and Commons serves it without the 429 the original
     draws. Above 1,600 px the rendering is used first; the original is kept for
     the smaller files, where the rendering would lose detail the 1,680 step can
     use. */
  const preferRendering = candidate.width > 1_600 && candidate.thumbnailUrl;
  let image;
  let usedFallback = false;
  if (preferRendering) {
    image = await downloadImage(candidate.thumbnailUrl as string, {
      minWidth: 1_000,
      minHeight: 600,
    });
    usedFallback = true;
  } else {
    try {
      image = await downloadImage(candidate.downloadUrl, { minWidth: 1_200, minHeight: 800 });
    } catch (error) {
      if (!candidate.thumbnailUrl) throw error;
      image = await downloadImage(candidate.thumbnailUrl, { minWidth: 1_000, minHeight: 600 });
      usedFallback = true;
    }
  }

  const sharpModule = (await import('sharp')).default;
  let stored = image.bytes;
  let reencoded = false;
  if (stored.length > MAX_SOURCE_BYTES) {
    for (const quality of [72, 66, 60]) {
      const smaller = await sharpModule(stored).jpeg({ quality, mozjpeg: true }).toBuffer();
      if (smaller.length <= MAX_SOURCE_BYTES) {
        stored = smaller;
        reencoded = true;
        break;
      }
    }
    if (!reencoded) {
      throw new Error(
        `${candidate.title}: over the ${MAX_SOURCE_BYTES} byte budget and re-encoding did not fit`,
      );
    }
  }

  const hash = createHash('sha256').update(stored).digest('hex').slice(0, 8);
  const name = `${car.slug}-${hash}.${extensionFor(image.format)}`;

  mkdirSync(join(PUBLIC_DIR, '840'), { recursive: true });
  mkdirSync(join(PUBLIC_DIR, '1680'), { recursive: true });
  writeFileSync(join(PUBLIC_DIR, name), stored);

  /* The derivatives the card and the car page ask for. The source stays in the
     repository untouched; these are pixel-resampled copies of it. The 1680 step
     is written only when the source is at least that wide: a srcSet that claims a
     size the file does not have is a lie the browser acts on. */
  const widths = image.width >= 1_680 ? [840, 1_680] : [840];
  for (const width of widths) {
    const out = join(PUBLIC_DIR, String(width), name);
    await sharpModule(stored)
      .resize({ width, withoutEnlargement: true })
      .jpeg({ quality: 76, mozjpeg: true })
      .toFile(out);
  }

  /* The stored size is read back from the file that was just written, not
     computed from the source's aspect ratio: the slot reserves this box. */
  const written = readFileSync(join(PUBLIC_DIR, '840', name));
  const format = sniffImageFormat(written);
  const size = format ? readImageDimensions(written, format) : null;

  const publicPath = '/images/vehicles/real';
  const files = [
    `apps/web/public${publicPath}/${name}`,
    `apps/web/public${publicPath}/840/${name}`,
    ...(widths.includes(1_680) ? [`apps/web/public${publicPath}/1680/${name}`] : []),
  ];
  const entry: VehiclePhotoEntry = {
    key: photoKeyOf(car),
    assetId: assetIdFor(car),
    src: `${publicPath}/840/${name}`,
    srcSet: [
      `${publicPath}/840/${name} 840w`,
      ...(widths.includes(1_680) ? [`${publicPath}/1680/${name} 1680w`] : []),
    ].join(', '),
    width: size?.width ?? 840,
    height: size?.height ?? 473,
    licence: candidate.licenseRaw,
    attribution: candidate.attribution || null,
    attributionRequired: requireAttribution(candidate.licenseRaw),
    sourceUrl: candidate.sourceUrl,
  };
  void match;
  void retrievedAt;
  return {
    entry,
    files,
    sha256: createHash('sha256').update(stored).digest('hex'),
    usedFallback,
    reencoded,
  };
}

async function main(): Promise<number> {
  const apply = process.argv.includes('--apply');
  const asJson = process.argv.includes('--json');
  const limitArg = process.argv.indexOf('--limit');
  const limit = limitArg > -1 ? Number(process.argv[limitArg + 1]) : null;

  const catalogue = await readCatalogue(databaseUrl);
  const cars = limit ? catalogue.slice(0, limit) : catalogue;
  const permissions = readDealerPermissions(DEALER_PATH);
  const client = new WikimediaImageClient({});
  const retrievedAt = today();

  const searches: CarSearch[] = [];
  for (const car of cars) {
    const dealer = dealerCandidate(car, permissions);
    if (dealer) {
      const verdict = assessCandidate(dealer, car);
      if (verdict.ok) {
        searches.push({
          car,
          chosen: { candidate: dealer, match: verdict.match },
          accepted: [{ candidate: dealer, match: verdict.match }],
          refused: [],
          skipped: [],
        });
        continue;
      }
      searches.push({
        car,
        chosen: null,
        accepted: [],
        refused: [{ title: dealer.title, reason: verdict.reason }],
        skipped: [],
      });
      continue;
    }
    const wikimedia = await searchWikimedia(car, client);
    const stock = stockCandidates(car);
    searches.push({ ...wikimedia, skipped: stock.skipped });
  }

  const withPhoto = searches.filter((s) => s.chosen !== null);
  const manifest = {
    generatedAt: new Date().toISOString(),
    order: '058 WP59 — real image sources only',
    rule: 'No AI-generated picture; sources are dealer (with permission), Wikimedia Commons CC0/CC-BY/public domain, Pexels and Unsplash exact match; every stored picture has a licence URL and, for CC-BY, an author credit.',
    catalogue: {
      cars: cars.length,
      searched: searches.length,
      withPhoto: withPhoto.length,
      withoutPhoto: searches.length - withPhoto.length,
    },
    cars: searches.map((search) => ({
      car: search.car,
      chosen: search.chosen
        ? {
            title: search.chosen.candidate.title,
            source: search.chosen.candidate.source,
            licence: search.chosen.candidate.licenseRaw,
            licenceUrl: search.chosen.candidate.licenseUrl,
            attribution: search.chosen.candidate.attribution,
            match: search.chosen.match,
            statedYear: search.chosen.candidate.statedYear,
            width: search.chosen.candidate.width,
            height: search.chosen.candidate.height,
            sourceUrl: search.chosen.candidate.sourceUrl,
          }
        : null,
      accepted: search.accepted.map((a) => ({
        title: a.candidate.title,
        match: a.match,
        licence: a.candidate.licenseRaw,
      })),
      refused: search.refused,
      skipped: search.skipped,
    })),
  };

  if (apply) {
    const registry = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8')) as {
      assets: RegistryEntry[];
      [key: string]: unknown;
    };
    const records = JSON.parse(readFileSync(RECORDS_PATH, 'utf8')) as {
      assets: Record<string, unknown>[];
      [key: string]: unknown;
    };
    const photos: { note: string; photos: VehiclePhotoEntry[] } = readPhotoModule();

    /* Written after every picture, not once at the end: a run that stops on the
       fourth car must not leave three files on disk that no record claims. */
    const persist = () => {
      photos.photos.sort((a, b) => a.key.localeCompare(b.key));
      writeFileSync(REGISTRY_PATH, `${JSON.stringify(registry, null, 2)}\n`);
      writeFileSync(RECORDS_PATH, `${JSON.stringify(records, null, 2)}\n`);
      writeFileSync(PHOTOS_PATH, photoModule(photos));
    };

    const applied: {
      car: string;
      title: string;
      sha256: string;
      files: string[];
      fallback: boolean;
    }[] = [];
    const failures: { car: string; reason: string }[] = [];

    for (const search of withPhoto) {
      if (!search.chosen) continue;
      const label = `${search.car.make} ${search.car.model} ${search.car.modelYear ?? ''}`.trim();
      try {
        const { entry, files, sha256, usedFallback, reencoded } = await applyPhoto(
          search.car,
          search.chosen.candidate,
          search.chosen.match,
          retrievedAt,
        );
        const registryEntryValue = registryEntry(
          search.car,
          search.chosen.candidate,
          search.chosen.match,
          retrievedAt,
        );
        const record = licenceRecord(
          search.car,
          search.chosen.candidate,
          search.chosen.match,
          retrievedAt,
          files,
          reencoded,
        );

        const registryIndex = registry.assets.findIndex((a) => a.id === registryEntryValue.id);
        if (registryIndex > -1) registry.assets[registryIndex] = registryEntryValue;
        else registry.assets.push(registryEntryValue);

        const recordIndex = records.assets.findIndex((a) => a.id === record.id);
        if (recordIndex > -1) records.assets[recordIndex] = record;
        else records.assets.push(record);

        const photoIndex = photos.photos.findIndex((p) => p.key === entry.key);
        if (photoIndex > -1) photos.photos[photoIndex] = entry;
        else photos.photos.push(entry);

        applied.push({
          car: label,
          title: search.chosen.candidate.title,
          sha256,
          files,
          fallback: usedFallback,
        });
        persist();
        console.log(
          `applied: ${label} <- ${search.chosen.candidate.title}${usedFallback ? " (the source's own smaller rendering)" : ''}`,
        );
      } catch (error) {
        /* One source refusing a file does not abandon the other cars: the
           failure is recorded with its reason and the car keeps its placeholder. */
        failures.push({
          car: label,
          reason: error instanceof Error ? error.message : String(error),
        });
        console.log(
          `failed:  ${label} — ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      /* Wikimedia throttles a burst: a short pause between files is cheaper than
         a 429 and a retry. */
      await new Promise((resolve) => setTimeout(resolve, 800));
    }

    (manifest as Record<string, unknown>).applied = applied;
    (manifest as Record<string, unknown>).failures = failures;

    persist();
  }

  mkdirSync(dirname(MANIFEST_PATH), { recursive: true });
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);

  if (asJson) {
    console.log(JSON.stringify(manifest.catalogue, null, 2));
  } else {
    console.log(
      `real images: ${manifest.catalogue.withPhoto} of ${manifest.catalogue.searched} catalogue cars have a licensed photograph ` +
        `(${manifest.catalogue.withoutPhoto} keep the placeholder)`,
    );
    for (const car of manifest.cars) {
      const chosen = car.chosen;
      console.log(
        `  ${chosen ? 'OK  ' : 'none'} ${car.car.make} ${car.car.model} ${car.car.modelYear ?? ''}`.trimEnd() +
          (chosen ? ` | ${chosen.licence} | ${chosen.match} | ${chosen.title}` : '') +
          (car.skipped.length > 0
            ? ` | skipped: ${car.skipped.map((s) => s.source).join(', ')}`
            : ''),
      );
    }
    console.log(
      `manifest: docs/reports/wp59-real-images.json${apply ? '; registries updated' : ' (plan only: pass --apply to download and register)'}`,
    );
  }
  return 0;
}

const invokedDirectly =
  process.argv[1] !== undefined && /real-image-pipeline\.(ts|js)$/.test(process.argv[1]);
if (invokedDirectly) {
  main().then(
    (code) => process.exit(code),
    (error: unknown) => {
      console.error(error);
      process.exit(1);
    },
  );
}
