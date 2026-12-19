import catalogueManifest from '../data/catalogue-3d.json' with { type: 'json' };
import studioManifest from '../../public/models/asset_manifest.json' with { type: 'json' };

/**
 * The 3D catalogue as the pages present it (order 097, section 10).
 *
 * One card per model the gate publishes, and the counts behind the page, all read
 * from the manifests that already exist: `src/data/catalogue-3d.json` (what the
 * pipeline published, with its licence and its LOD files) and
 * `public/models/asset_manifest.json` (the file the studio viewer actually loads).
 *
 * Nothing here is written by hand, so the page cannot drift from the data: when the
 * owner's interior decision puts the 57 measured models back, the grid grows on its
 * own, and a model the gate rejects never appears as a card.
 *
 * A card is only `ready` when the viewer can open it: the same id has to be a vehicle
 * in the studio manifest with a LOD level the viewer can load. A published row whose
 * files the viewer does not describe is shown as `unloadable` rather than as a model
 * that works.
 */

type RawAsset = {
  id: string;
  kind?: string;
  car?: string;
  make?: string;
  model?: string;
  years?: string;
  generation?: string;
  tier?: string;
  render?: string;
  interiorRender?: string;
  license_type?: string;
  license_label?: string;
  license_url?: string;
  studioTier?: string;
  lods?: { level?: number; file?: string; url?: string; bytes?: number; triangles?: number }[];
};

type RawManifest = {
  count?: number;
  publishSet?: {
    measured?: number;
    published?: number;
    excluded?: number;
    flat?: number;
    readmittedPendingGate?: number;
  };
  assets: RawAsset[];
};

type StudioAsset = {
  id?: string;
  kind?: string;
  lods?: { level?: number; unavailable?: boolean; file?: string }[];
};

const manifest = catalogueManifest as unknown as RawManifest;
const studio = studioManifest as unknown as { assets: StudioAsset[] };

/**
 * A generation value the catalogue must not print as a generation. The gate records
 * provenance tokens in the same field ("verified-2025", "new", "old", "single", an
 * engine code), and a card that prints "new" beside a model year reads as a fact.
 * Section 9 corrects the values in the data; this keeps a wrong one off the page
 * until it is.
 */
const NOT_A_GENERATION = /^(?:new|old|single|unknown|n\/a|-|verified-\d{4}|ea\d{2,3})$/i;

export function displayGeneration(generation: string | undefined): string | null {
  const value = (generation ?? '').trim();
  if (!value) return null;
  return NOT_A_GENERATION.test(value) ? null : value;
}

export type CatalogueCard = {
  id: string;
  name: string;
  years: string | null;
  generation: string | null;
  /** The licence as the card prints it: the obligation travels with the picture. */
  licence: { label: string; url: string | null } | null;
  render: string | null;
  interiorRender: string | null;
  /** How many LOD files the manifest carries for this model, and their total size. */
  lodTiers: number;
  lodBytes: number;
  /** Triangles in the heaviest LOD the manifest describes, when it records them. */
  triangles: number | null;
  /** True when the studio viewer can load this model: it is a vehicle with a usable LOD. */
  loadable: boolean;
  state: 'ready' | 'unloadable';
};

export type CatalogueSummary = {
  /** What the gate published, from the manifest's own publish set. */
  published: number;
  /** Cards the page draws: every published model. */
  cards: number;
  /** Published models the viewer cannot open. */
  unloadable: number;
  /** The rest of the measured set, so the page can say what it is not showing. */
  excluded: number;
  flat: number;
  pendingGate: number;
  measured: number;
  lodTiers: { min: number; max: number };
};

function studioVehicle(id: string): StudioAsset | undefined {
  return studio.assets.find((a) => a.id === id && (a.kind ?? 'vehicle') === 'vehicle');
}

function isLoadable(id: string): boolean {
  const vehicle = studioVehicle(id);
  if (!vehicle?.lods?.length) return false;
  /* The viewer loads level 0 (high) for the studio default; an entry the manifest
     marks unavailable points at bytes the catalogue does not vouch for, so the
     viewer must not load it and the card must not promise it. */
  const high = vehicle.lods.find((l) => l.level === 0) ?? vehicle.lods[0];
  return Boolean(high && !high.unavailable && high.file);
}

function toCard(asset: RawAsset): CatalogueCard {
  const lods = (asset.lods ?? []).filter((l) => l.file || l.url);
  const loadable = isLoadable(asset.id);
  const name = asset.car ?? [asset.make, asset.model].filter(Boolean).join(' ') ?? asset.id;
  return {
    id: asset.id,
    name: name || asset.id,
    years: asset.years ?? null,
    generation: displayGeneration(asset.generation),
    licence: asset.license_label
      ? { label: asset.license_label, url: asset.license_url ?? null }
      : asset.license_type
        ? { label: asset.license_type.toUpperCase(), url: asset.license_url ?? null }
        : null,
    render: asset.render ?? null,
    interiorRender: asset.interiorRender ?? null,
    lodTiers: lods.length,
    lodBytes: lods.reduce((sum, l) => sum + (l.bytes ?? 0), 0),
    triangles: lods.find((l) => l.level === 0)?.triangles ?? null,
    loadable,
    state: loadable ? 'ready' : 'unloadable',
  };
}

/** Every model the catalogue publishes, in the manifest's order. */
export function catalogueCards(): CatalogueCard[] {
  return manifest.assets.filter((a) => (a.kind ?? 'vehicle') === 'vehicle').map(toCard);
}

/** The counts the page prints, all from the manifest — never a literal. */
export function catalogueSummary(cards: CatalogueCard[] = catalogueCards()): CatalogueSummary {
  const tiers = cards.map((c) => c.lodTiers).filter((n) => n > 0);
  const set = manifest.publishSet ?? {};
  return {
    published: set.published ?? cards.length,
    cards: cards.length,
    unloadable: cards.filter((c) => !c.loadable).length,
    excluded: set.excluded ?? 0,
    flat: set.flat ?? 0,
    pendingGate: set.readmittedPendingGate ?? 0,
    measured: set.measured ?? 0,
    lodTiers: {
      min: tiers.length ? Math.min(...tiers) : 0,
      max: tiers.length ? Math.max(...tiers) : 0,
    },
  };
}

/** The ids the studio viewer can open at all, test models and catalogue models alike. */
export function studioModelIds(): string[] {
  return studio.assets
    .filter((a) => (a.kind ?? 'vehicle') === 'vehicle' && typeof a.id === 'string')
    .map((a) => a.id as string);
}

/** One model by id, for a page that was opened on `?model=`. */
export function catalogueCard(id: string | undefined): CatalogueCard | undefined {
  if (!id) return undefined;
  return catalogueCards().find((c) => c.id === id);
}
