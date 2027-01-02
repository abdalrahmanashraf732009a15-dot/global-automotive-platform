import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { preload } from 'react-dom';
import { getVehicleById, queryVehicles, type VehicleDetail } from '@/lib/catalog';
import { SourceLink } from '@gap/ui';
import PageShell from '@/components/PageShell';
import { FEATURES } from '@/lib/features';
import { GarageGate } from '@/components/SurfaceGate';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { CarGallery, type GalleryPhoto } from '@/components/CarGallery';
import { ShareButton } from '@/components/ShareButton';
import { vehiclePhoto } from '@/lib/vehicle-photos';
import { garageAddHref } from '@/lib/garage-link';
import { carPhoto } from '@/lib/car-photos';
import { ASSET_CARS, isDisplayed, type DisplayState } from '@/lib/image-display';
import { resolveSpecLabel, specLabel, type SpecKind } from '@/lib/spec-labels';
import { displayState } from '@/lib/image-display-db';
import { carTitle } from '@/lib/car-title';
import { sourceBadgeKey } from '@/lib/source-badge';
import { compareHref, studioModelForBody } from '@/lib/car-actions';

/* One car page, one source: the API's record for this id. The page used to draw
 * the static snapshot's row when that file held the id and the API's record
 * otherwise, which is how one car could print one year, one trim and one price on
 * the grid and another on its own page. */

type P = { params: Promise<{ locale: string; id: string }> };

/* One 16px glyph per fact row, drawn on the same 24 grid as the studio's marks so
   the grid reads as one set. */
const FACT_ICONS: Record<string, React.ReactNode> = {
  body: <path d="M3 14h18M5 14l2-5h10l2 5M7 14v3M17 14v3" />,
  seats: <path d="M7 4v9m0 0h7a3 3 0 0 1 3 3v4M7 13H5a2 2 0 0 0-2 2v2" />,
  doors: <path d="M4 5h11l5 4v10H4zM15 5v14" />,
  fuel: <path d="M6 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16M4 21h13M9 8h3" />,
  drive: <path d="M12 4v6m0 0-4 3m4-3 4 3M6 17h12" />,
  gearbox: <path d="M7 5v14M12 5v14M17 5v14M7 9h10M7 15h10" />,
  year: <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
  trim: <path d="M4 7h16M4 12h10M4 17h13" />,
};

function FactIcon({ name }: { name: keyof typeof FACT_ICONS | string }) {
  return (
    <svg
      className="car-fact-icon"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {FACT_ICONS[name] ?? FACT_ICONS.trim}
    </svg>
  );
}

// Static generation with 60s revalidation: metadata must be in the initial
// <head> (a slow async generateMetadata gets streamed into <body>, which
// Lighthouse and crawlers do not count). CI builds the web app with the API
// already running; unknown ids still render on demand (dynamicParams default).
export const revalidate = 60;

/**
 * How many car pages the build prerenders, per locale.
 *
 * Every prerendered car page asks the API for its record and its similar row, and
 * `next build` renders pages in parallel workers that do not share a fetch cache,
 * so the same page costs its requests once per worker. Asking for the whole
 * catalogue spent the API's own server bucket (WP51, 1000 requests a minute per
 * source IP) and the build died at page 144 of 288 on a 429. The catalogue is
 * heading for 300+ models, so prerendering all of it does not scale either way.
 *
 * The first page of the catalogue is prerendered and the rest are rendered on
 * demand and cached for 60 s by `revalidate` above: the same HTML, built when
 * someone asks for it instead of all at once. This is not a cache of the data:
 * every request still goes to the API.
 */
const PRERENDERED_CARS = 12;

export async function generateStaticParams() {
  let fromApi: string[] = [];
  try {
    /* Only the prerendered slice is asked for: walking the whole catalogue
       to keep twelve ids spent the list walk (and its cap) on rows this
       function throws away. */
    fromApi = (await queryVehicles({ take: PRERENDERED_CARS })).items.map((v) => v.id);
  } catch {
    fromApi = [];
  }
  const ids = [...new Set(fromApi)].slice(0, PRERENDERED_CARS);
  return ids.flatMap((id) => [
    { locale: 'ar', id },
    { locale: 'en', id },
  ]);
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, id } = await params;
  const v = await getVehicleById(id);
  /* Null here is only a 404/400 from the API (a 500 throws), so it is a real
     unknown car: answer the not-found page, never an empty metadata shell
     around it. The status is a real 404 because no loading.tsx wraps this
     segment (the catalogue skeleton is scoped to cars/(list)). */
  if (!v) notFound();
  return {
    title: carTitle({ year: v.year, make: v.make, model: v.model }),
    // No page-level description: this generateMetadata awaits the API, so Next
    // streams it and the meta tag lands in <body>, where Lighthouse (and some
    // crawlers) do not count it. The layout's description stays in <head>.
    alternates: {
      canonical: `/${locale}/cars/${id}`,
      languages: { ar: `/ar/cars/${id}`, en: `/en/cars/${id}` },
    },
  };
}

/* The one shape this page draws, built from the API's record for the id. Every
   figure is nullable because every figure is nullable in the record: a value the
   catalogue does not carry stays null and the page says so, never a zero. */
type View = {
  id: string;
  makeSlug: string;
  modelSlug: string;
  make: string;
  model: string;
  year: number | null;
  trim: string | null;
  /* The API's `bodyStyle`: the record's own body classification, and the only field
     this page reads for it. `bodyKey` used to carry the same value a second time, so
     a `??` between them looked like a fallback and could only ever hide which field
     the page actually draws. */
  body: string | null;
  fuel: string | null;
  electrification: string | null;
  drivetrain: string | null;
  transmission: string | null;
  seats: number | null;
  doors: number | null;
  powerHp: number | null;
  torqueNm: number | null;
  displacementCc: number | null;
  cylinders: number | null;
  zeroTo100: number | null;
  topSpeed: number | null;
  weightKg: number | null;
  /* The rest of the detail record the page used to drop: the engine's own
     name/layout/aspiration, power in kW, the rev ceiling, the emissions
     standard, the gearbox's gears and stated name, and the model's segment.
     Every one is nullable in the record and stays null here. */
  segment: string | null;
  engineName: string | null;
  engineLayout: string | null;
  aspiration: string | null;
  powerKw: number | null;
  maxRpm: number | null;
  emissions: string | null;
  gears: number | null;
  transmissionName: string | null;
  cargoL: number | null;
  fuelTankL: number | null;
  dims: {
    lengthMm: number | null;
    widthBodyMm: number | null;
    widthWithMirrorsMm: number | null;
    widthMirrorsState: string | null;
    heightMm: number | null;
    wheelbaseMm: number | null;
    payloadKg: number | null;
    towingBrakedKg: number | null;
  };
  specs: Record<string, unknown>;
  photo: ReturnType<typeof vehiclePhoto>;
  /* Every approved gallery picture the record carries: media[] rows resolved
     through the same file/display gate as the primary, deduplicated by file.
     Empty when none resolve; the page then falls back to the single photo. */
  photos: GalleryPhoto[];
  alt: string;
  /* The record's own verification status, read for the source badge: the badge
     prints only on a live record (lib/source-badge), so a retired one is told
     apart here rather than in the badge's own markup. */
  status: string | null;
  sources: { name: string; url: string | null; retrievedAt: string | null }[];
};

function fromDetail(v: VehicleDetail, display: DisplayState): View {
  const engine = (v.engine ?? {}) as Record<string, unknown>;
  const dims = (v.dimensions ?? {}) as Record<string, unknown>;
  const num = (value: unknown) => (typeof value === 'number' ? value : null);
  /* Dataset sentinels ("unknown", "not_recorded", ...) are not values: they
     resolve to null so the page states «غير مسجّل» / "Not recorded" instead
     of printing the raw sentinel word. */
  const SENTINELS = new Set([
    'unknown',
    'not_recorded',
    'not_stated',
    'not_specified',
    'n/a',
    'null',
  ]);
  const str = (value: unknown) =>
    typeof value === 'string' &&
    value.trim() !== '' &&
    !SENTINELS.has(value.trim().toLowerCase().replace(/\s+/g, '_'))
      ? value
      : null;
  const clean = (value: string | null | undefined) => str(value);
  return {
    id: v.id,
    makeSlug: v.makeSlug,
    modelSlug: v.modelSlug,
    make: v.make,
    model: v.model,
    year: v.year ?? null,
    trim: clean(v.trim),
    body: clean(v.bodyStyle),
    fuel: clean(v.fuelType),
    electrification: clean(v.electrification),
    drivetrain: clean(v.drivetrainName),
    transmission: clean(v.transmissionType),
    /* Seats, doors and top speed are the record's own figures (0041): null when
       the record states none, and the page says so per field rather than
       dropping the row. */
    seats: v.seats ?? null,
    doors: v.doors ?? null,
    powerHp: v.powerHp ?? num(engine.powerHp),
    torqueNm: v.torqueNm ?? num(engine.torqueNm),
    /* The record carries both and the labels exist, but the page never read
       them: the performance tab omitted the engine's size and cylinder count
       for every car. */
    displacementCc: v.displacementCc ?? num(engine.displacementCc),
    cylinders: v.cylinders ?? num(engine.cylinders),
    zeroTo100: v.acceleration0To100 ?? null,
    topSpeed: v.topSpeedKmh ?? null,
    weightKg: num(dims.curbWeightKg),
    segment: clean(v.segment),
    engineName: clean(v.engineName) ?? str(engine.name),
    engineLayout: str(engine.layout),
    aspiration: str(engine.aspiration),
    powerKw: v.powerKw ?? num(engine.powerKw),
    maxRpm: num(engine.maxRpm),
    emissions: str(engine.emissionsStandard),
    gears: v.transmission?.gears ?? v.transmissionGears ?? null,
    transmissionName: clean(v.transmission?.name),
    cargoL: num(dims.cargoVolumeL),
    fuelTankL: num(dims.fuelTankL),
    dims: {
      lengthMm: num(dims.lengthMm),
      widthBodyMm: num(dims.widthBodyMm),
      widthWithMirrorsMm: num(dims.widthWithMirrorsMm),
      widthMirrorsState: str(dims.widthMirrorsState),
      heightMm: num(dims.heightMm),
      wheelbaseMm: num(dims.wheelbaseMm),
      payloadKg: num(dims.payloadKg),
      towingBrakedKg: num(dims.towingBrakedKg),
    },
    specs: v.specifications ?? {},
    /* The detail page used to draw only the five studio renders, so a car whose
       record carries a catalogue picture showed the placeholder. The fallback is
       the same resolver the cards use, under the same display gate: the render
       first, then the row's own picture, then the placeholder. Both resolvers
       answer with a file they can name exactly, so a car never borrows another
       car's picture. */
    photo: vehiclePhoto(v, display) ?? carPhoto(v.imageKey ?? null, display),
    photos: (() => {
      const seen = new Set<string>();
      const out: GalleryPhoto[] = [];
      for (const row of v.media ?? []) {
        const resolved = row.storageKey ? carPhoto(row.storageKey, display) : null;
        if (!resolved || seen.has(resolved.src)) continue;
        seen.add(resolved.src);
        out.push({
          photo: resolved,
          alt: row.altText?.trim() ? row.altText : '',
        });
      }
      return out;
    })(),
    alt: carTitle({ year: v.year, make: v.make, model: v.model }),
    status: v.verificationStatus ?? null,
    /* The API cites each source with its own URL and retrieval date, so the list
       is already distinct pages; nothing is derived from a field map any more. */
    sources: v.sources,
  };
}

export default async function Car({ params }: P) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('car');
  const ui = await getTranslations('ui');

  const display = await displayState();
  const v = await getVehicleById(id);
  if (!v) notFound();
  const car = fromDetail(v, display);
  /* One recorded source and a live status, or no badge at all: the count says
     nothing about a value being checked field by field, about the documents being
     independent, or about their agreeing (lib/source-badge). */
  const badge = sourceBadgeKey(car.sources.length, car.status);

  /* No price is printed (order 060 WP56): the rail opens with the car's own
     figures and the actions below it, and there is no amount anywhere on the page. */

  /* A figure the record does not hold is not drawn at all: an empty tile or a
     "Not available" row reads as a broken page, and the same rule already keeps
     empty sections off the other pages. */
  const tiles = [
    car.powerHp != null && { value: String(car.powerHp), unit: ui('unitHp'), label: t('power') },
    car.torqueNm != null && { value: String(car.torqueNm), unit: 'Nm', label: t('torque') },
    car.zeroTo100 != null && {
      value: String(car.zeroTo100),
      unit: ui('unitSeconds'),
      label: ui('specZeroToHundred'),
    },
    car.topSpeed != null && {
      value: String(car.topSpeed),
      unit: ui('unitKm'),
      label: t('topSpeed'),
    },
    car.weightKg != null && { value: String(car.weightKg), unit: 'kg', label: t('weight') },
  ].filter(Boolean) as { value: string; unit: string; label: string }[];

  /* Every category the page knows about is listed, and a category the record
     does not hold says so in the manufacturer's own words — "Not published by
     the manufacturer" (car.unknown, both locales) — instead of the row
     disappearing. Dropping the row left a visitor unable to tell a car whose
     fuel type the maker never published from a page that lost the field, and
     the empty row is the reading the catalogue's own rule forbids: a missing
     value is stated, never filled in and never hidden. */
  const stated = (value: string | null | undefined) =>
    value == null || value === '' ? t('unknown') : value;
  /* The record's own value is not the site's word for it (import fix §4): one table
     turns it into an approved label, and a Latin acronym (SUV) is isolated so an
     Arabic paragraph cannot reorder it. */
  const specLocale = locale === 'ar' ? 'ar' : 'en';
  const spec = (kind: SpecKind, value: string | null | undefined): string | null => {
    /* A label is a message key, or fixed text for SUV or for a value nobody approved; the
       page resolves it with the `ui` translator it already has, so the label module imports
       no catalogue. */
    const resolved = resolveSpecLabel(specLabel(kind, value, specLocale), ui);
    if (resolved == null) return null;
    return resolved.ltr ? `\u2066${resolved.text}\u2069` : resolved.text;
  };
  /* The drivetrain's own missing state. `t('unknown')` says the manufacturer did
     not publish the value, which this field cannot support: the absence is in our
     dataset, not a statement about the maker. Every other field keeps `stated()`. */
  const statedDrive = (value: string | null | undefined) =>
    value == null || value === '' ? t('notSpecified') : value;
  /* 0065 qualifiers: `not_stated` and NULL both stay unstated; the page never
     turns a fitted boolean into a guessed position, connection or scope. */
  const qualifier = (value: unknown, labels: Record<string, string>): string | null =>
    typeof value === 'string' && value !== 'not_stated' ? (labels[value] ?? null) : null;
  const equipment = (fitted: unknown, detail: string | null): string | null =>
    fitted === true ? (detail ?? t('equipmentYes')) : fitted === false ? t('equipmentNo') : detail;
  const octane = (): string | null => {
    const rating = car.specs.octaneRating;
    const sourceValue = car.specs.octaneSourceValue;
    const sourceScale = car.specs.octaneSourceScale;
    if (typeof sourceValue === 'number' && typeof sourceScale === 'string') {
      const source = `${sourceValue} ${sourceScale.toUpperCase()}`;
      return car.specs.octaneConverted === true && typeof rating === 'number'
        ? `${source} (${rating} RON, ${t('octaneConverted')})`
        : source;
    }
    return typeof rating === 'number' ? `${rating} RON` : null;
  };
  /* The year and the trim are two facts the page asks for, and a record that
     states neither still answers: the row prints the site's dash in both
     languages. Inventing a year is the one thing the catalogue forbids. */
  const facts = [
    ['body', t('body'), stated(spec('body', car.body))],
    ['trim', t('segment'), stated(spec('segment', car.segment))],
    ['seats', t('seats'), car.seats == null ? t('unknown') : String(car.seats)],
    ['doors', t('doors'), car.doors == null ? t('unknown') : String(car.doors)],
    ['fuel', t('fuel'), stated(spec('fuel', car.fuel))],
    ['drive', t('drivetrain'), statedDrive(spec('drive', car.drivetrain))],
    ['gearbox', t('transmission'), stated(spec('transmission', car.transmission))],
    ['year', t('year'), car.year == null ? '—' : String(car.year)],
    ['trim', t('trim'), car.trim ?? '—'],
  ] as [string, string, string][];

  const dims = (
    [
      [t('length'), car.dims.lengthMm == null ? null : `${car.dims.lengthMm} mm`],
      [t('widthBody'), car.dims.widthBodyMm == null ? null : `${car.dims.widthBodyMm} mm`],
      [
        t('widthMirrors'),
        car.dims.widthWithMirrorsMm == null
          ? null
          : `${car.dims.widthWithMirrorsMm} mm${car.dims.widthMirrorsState && car.dims.widthMirrorsState !== 'not_stated' ? ` (${car.dims.widthMirrorsState})` : ''}`,
      ],
      [t('height'), car.dims.heightMm == null ? null : `${car.dims.heightMm} mm`],
      [t('wheelbase'), car.dims.wheelbaseMm == null ? null : `${car.dims.wheelbaseMm} mm`],
      [t('weight'), car.weightKg == null ? null : `${car.weightKg} kg`],
      [t('cargo'), car.cargoL == null ? null : String(car.cargoL)],
      [t('fuelTank'), car.fuelTankL == null ? null : String(car.fuelTankL)],
      [t('seats'), car.seats == null ? null : String(car.seats)],
      [t('doors'), car.doors == null ? null : String(car.doors)],
      [t('payload'), car.dims.payloadKg == null ? null : `${car.dims.payloadKg} kg`],
      [t('towingBraked'), car.dims.towingBrakedKg == null ? null : `${car.dims.towingBrakedKg} kg`],
      /* Qualified figures only: the API already nulls a cycle-less
         consumption/range and a basis-less battery, so a row here always
         carries its qualifier beside the number. */
      [
        t('consumption'),
        typeof car.specs.consumptionCombinedLPer100km === 'number'
          ? `${car.specs.consumptionCombinedLPer100km} (${String(car.specs.consumptionCycle).toUpperCase()})`
          : null,
      ],
      [
        t('electricRange'),
        typeof car.specs.electricRangeKm === 'number'
          ? `${car.specs.electricRangeKm} km (${String(car.specs.electricRangeCycle).toUpperCase()})`
          : null,
      ],
      [
        t('batteryGross'),
        typeof car.specs.batteryCapacityGrossKwh === 'number'
          ? String(car.specs.batteryCapacityGrossKwh)
          : null,
      ],
      [
        t('batteryUsable'),
        typeof car.specs.batteryCapacityUsableKwh === 'number'
          ? String(car.specs.batteryCapacityUsableKwh)
          : null,
      ],
      [
        t('hydrogenTank'),
        typeof car.specs.hydrogenTankCapacityKg === 'number'
          ? String(car.specs.hydrogenTankCapacityKg)
          : null,
      ],
      [
        t('hydrogenRange'),
        typeof car.specs.hydrogenRangeKm === 'number'
          ? `${car.specs.hydrogenRangeKm} km (${String(car.specs.hydrogenRangeCycle).toUpperCase()})`
          : null,
      ],
      [t('octane'), octane()],
    ] as [string, string | null][]
  ).filter(([, value]) => value) as [string, string][];

  const features = (
    [
      [
        t('parkingSensors'),
        equipment(
          car.specs.parkingSensors,
          qualifier(car.specs.parkingSensorsPosition, {
            front: t('qualifierFront'),
            rear: t('qualifierRear'),
            front_and_rear: t('qualifierFrontAndRear'),
          }),
        ),
      ],
      [
        t('appleCarplay'),
        equipment(
          car.specs.appleCarplay,
          qualifier(car.specs.appleCarplayConnection, {
            wired: t('qualifierWired'),
            wireless: t('qualifierWireless'),
            wired_and_wireless: t('qualifierWiredAndWireless'),
          }),
        ),
      ],
      [
        t('androidAuto'),
        equipment(
          car.specs.androidAuto,
          qualifier(car.specs.androidAutoConnection, {
            wired: t('qualifierWired'),
            wireless: t('qualifierWireless'),
            wired_and_wireless: t('qualifierWiredAndWireless'),
          }),
        ),
      ],
      [
        t('powerSeats'),
        equipment(
          car.specs.powerSeats,
          qualifier(car.specs.powerSeatsScope, {
            driver_only: t('qualifierDriverOnly'),
            front_seats: t('qualifierFrontSeats'),
            front_and_rear: t('qualifierFrontAndRearSeats'),
          }),
        ),
      ],
      [
        t('audioSystem'),
        typeof car.specs.audioSystemBrand === 'string' && car.specs.audioSystemBrand.trim() !== ''
          ? car.specs.audioSystemBrand
          : null,
      ],
    ] as [string, string | null][]
  ).filter(([, value]) => value) as [string, string][];

  /* The approved page groups the full specifications into category cards
     (engine, transmission, dimensions, identity, equipment, energy) in a
     three-column grid. Every row below is a figure already read above —
     the grouping only decides which card it sits in, and a category with
     no documented row is not drawn. */
  const rowsOf = (pairs: [string, string | null][]) =>
    pairs.filter(([, value]) => value) as [string, string][];
  const specCards: { key: string; title: string; icon: string; rows: [string, string][] }[] = [
    {
      key: 'engine',
      title: t('enginePerformance'),
      icon: 'gearbox',
      rows: rowsOf([
        [t('engine'), car.engineName],
        [t('engineLayout'), car.engineLayout],
        [t('aspiration'), spec('aspiration', car.aspiration)],
        [t('power'), car.powerHp == null ? null : `${car.powerHp} ${ui('unitHp')}`],
        [t('powerKw'), car.powerKw == null ? null : String(car.powerKw)],
        [t('torque'), car.torqueNm == null ? null : `${car.torqueNm} Nm`],
        [t('displacement'), car.displacementCc == null ? null : String(car.displacementCc)],
        [t('cylinders'), car.cylinders == null ? null : String(car.cylinders)],
        [
          ui('specZeroToHundred'),
          car.zeroTo100 == null ? null : `${car.zeroTo100} ${ui('unitSeconds')}`,
        ],
        [t('topSpeed'), car.topSpeed == null ? null : `${car.topSpeed} ${ui('unitKm')}`],
        [t('maxRpm'), car.maxRpm == null ? null : String(car.maxRpm)],
        [t('emissions'), car.emissions],
      ]),
    },
    {
      key: 'drive',
      title: t('transmissionDrive'),
      icon: 'drive',
      rows: rowsOf([
        [t('transmission'), spec('transmission', car.transmission)],
        [t('gears'), car.gears == null ? null : String(car.gears)],
        [t('transmissionName'), car.transmissionName],
        [t('drivetrain'), spec('drive', car.drivetrain)],
        [t('fuel'), spec('fuel', car.fuel)],
        [t('electrification'), spec('electrification', car.electrification)],
      ]),
    },
    {
      key: 'identity',
      title: t('identityBody'),
      icon: 'body',
      rows: facts.map(([, label, value]) => [label, value] as [string, string]),
    },
    {
      key: 'features',
      title: t('features'),
      icon: 'seats',
      rows: features,
    },
    {
      key: 'energy',
      title: t('energy'),
      icon: 'fuel',
      rows: dims.filter(([label]) =>
        [
          t('consumption'),
          t('electricRange'),
          t('batteryGross'),
          t('batteryUsable'),
          t('hydrogenTank'),
          t('hydrogenRange'),
          t('octane'),
          t('fuelTank'),
        ].includes(label),
      ),
    },
  ].filter((card) => card.rows.length > 0);

  /* The four stat figures under the title, each with its icon, from the
     record only: a figure the record does not carry is simply absent. */
  const headStats = [
    car.displacementCc != null
      ? {
          icon: 'fuel',
          value: `${(car.displacementCc / 1000).toFixed(1)}L`,
          label: t('engine'),
        }
      : spec('fuel', car.fuel)
        ? { icon: 'fuel', value: spec('fuel', car.fuel) as string, label: t('fuel') }
        : null,
    car.powerHp != null
      ? { icon: 'gearbox', value: `${car.powerHp} ${ui('unitHp')}`, label: t('power') }
      : null,
    car.gears != null
      ? { icon: 'trim', value: String(car.gears), label: t('gears') }
      : spec('transmission', car.transmission)
        ? {
            icon: 'trim',
            value: spec('transmission', car.transmission) as string,
            label: t('transmission'),
          }
        : null,
    spec('drive', car.drivetrain)
      ? { icon: 'drive', value: spec('drive', car.drivetrain) as string, label: t('drivetrain') }
      : null,
  ].filter(Boolean) as { icon: string; value: string; label: string }[];

  /* Trim siblings are catalogue records for the same make, model, year and
     body: the rail links to each record and the differences table below
     compares only their documented summary fields. A sibling from another
     year or body is a different configuration family, never a trim here.
     The siblings and the similar row are independent reads, so they run
     together and fail apart: either one failing hides its own section
     instead of taking the car's own page down with it. */
  const [siblingAnswer, similarAnswer] = await Promise.allSettled([
    queryVehicles({ model: car.modelSlug, take: 100 }),
    /* No stated body, no similar row: asking without the body filter
       answered with the catalogue's first cars under a "similar" heading
       they had not earned. The section below already hides on an empty
       list, which is also where a failed read lands. */
    car.body ? queryVehicles({ body: car.body.toLowerCase(), take: 4 }) : Promise.resolve(null),
  ]);
  const siblingsAvailable = siblingAnswer.status === 'fulfilled';
  const siblings = siblingsAvailable
    ? siblingAnswer.value.items
        .filter(
          (r) =>
            r.makeSlug === car.makeSlug &&
            r.year === car.year &&
            (r.bodyStyle ?? null) === car.body,
        )
        .slice(0, 12)
    : [];
  const trimRows = siblings.length
    ? siblings
    : [
        {
          id: car.id,
          trim: car.trim,
          engineName: car.engineName,
          displacementCc: car.displacementCc,
          cylinders: car.cylinders,
          fuelType: car.fuel,
          powerHp: car.powerHp,
          torqueNm: car.torqueNm,
          transmissionType: car.transmission,
          transmissionGears: car.gears,
          drivetrainName: car.drivetrain,
          seats: car.seats,
          doors: car.doors,
          topSpeedKmh: car.topSpeed,
          acceleration0To100: car.zeroTo100,
          lengthMm: car.dims.lengthMm,
          widthBodyMm: car.dims.widthBodyMm,
          heightMm: car.dims.heightMm,
          wheelbaseMm: car.dims.wheelbaseMm,
        },
      ];
  const diffValue = (value: string | number | null | undefined, unit = '') =>
    value == null ||
    value === '' ||
    (typeof value === 'string' &&
      ['unknown', 'not_recorded', 'not_stated', 'not_specified', 'n/a', 'null'].includes(
        value.trim().toLowerCase().replace(/\s+/g, '_'),
      ))
      ? t('unknown')
      : `${value}${unit}`;
  const diffFields: [string, (r: (typeof trimRows)[number]) => string][] = [
    [t('engine'), (r) => diffValue(r.engineName)],
    [t('displacement'), (r) => diffValue(r.displacementCc)],
    [t('cylinders'), (r) => diffValue(r.cylinders)],
    [t('fuel'), (r) => diffValue(spec('fuel', r.fuelType))],
    [t('power'), (r) => diffValue(r.powerHp, ` ${ui('unitHp')}`)],
    [t('torque'), (r) => diffValue(r.torqueNm, ' Nm')],
    [t('transmission'), (r) => diffValue(spec('transmission', r.transmissionType))],
    [t('gears'), (r) => diffValue(r.transmissionGears)],
    [t('drivetrain'), (r) => diffValue(spec('drive', r.drivetrainName))],
    [t('seats'), (r) => diffValue(r.seats)],
    [t('doors'), (r) => diffValue(r.doors)],
    [t('topSpeed'), (r) => diffValue(r.topSpeedKmh, ` ${ui('unitKm')}`)],
    [ui('specZeroToHundred'), (r) => diffValue(r.acceleration0To100, ` ${ui('unitSeconds')}`)],
    [t('length'), (r) => diffValue(r.lengthMm, ` ${t('unitMm')}`)],
    [t('widthBody'), (r) => diffValue(r.widthBodyMm, ` ${t('unitMm')}`)],
    [t('height'), (r) => diffValue(r.heightMm, ` ${t('unitMm')}`)],
    [t('wheelbase'), (r) => diffValue(r.wheelbaseMm, ` ${t('unitMm')}`)],
  ];
  const differences =
    !siblingsAvailable || siblingAnswer.value.total > 100
      ? []
      : diffFields
          .map(([label, read]) => [label, trimRows.map(read)] as [string, string[]])
          .filter(
            ([, values]) =>
              new Set(values).size > 1 && values.some((value) => value !== t('unknown')),
          );
  /* All four blueprint figures are always stated: the documented value, or
     «غير مسجّل» when the record has none. Nothing is invented to fill a line. */
  const blueprint = [
    [t('length'), car.dims.lengthMm],
    [t('wheelbase'), car.dims.wheelbaseMm],
    [t('widthBody'), car.dims.widthBodyMm],
    [t('height'), car.dims.heightMm],
  ] as [string, number | null][];
  const blueprintMax = Math.max(1, ...blueprint.map(([, value]) => value ?? 0));
  const hasBlueprint = blueprint.some(([, value]) => value != null);
  /* The blueprint already states length, wheelbase, width and height. The fact
     grid below it carries the remaining dimension-adjacent figures only, so the
     same documented number is not printed twice in one section. */
  const blueprintLabels = new Set(blueprint.map(([label]) => label));
  const dimensionFacts = dims.filter(([label]) => !blueprintLabels.has(label));

  /* Similar vehicles come from the catalogue the buyer just browsed: same body
     style, never the car being read. Asked of the API as a filtered, four-row
     query rather than by pulling the whole catalogue into every car page: the
     build prerenders one page per car, and paging the catalogue from each of them
     spent the API's rate limit on work the filter does in one call. */
  const similar =
    similarAnswer.status === 'fulfilled' && similarAnswer.value
      ? similarAnswer.value.items.filter((r) => r.id !== car.id).slice(0, 3)
      : [];

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: carTitle({ year: car.year, make: car.make, model: car.model }),
    brand: { '@type': 'Brand', name: car.make },
    model: car.model,
    ...(car.year ? { vehicleModelDate: String(car.year) } : {}),
  };

  const bodyPill = spec('body', car.body);

  /* Rows carry their fact key beside the label: the icon is chosen by the
     key, not by the localized label, which never matched an icon name and
     drew the trim glyph on every row. */
  const factGrid = (rows: [string, string, string?][], withIcons: boolean) => (
    <dl className={`car-facts${withIcons ? ' car-facts-icons' : ''}`}>
      {rows.map(([label, value, icon]) => (
        <div key={label}>
          {withIcons && icon ? <FactIcon name={icon} /> : null}
          <dt>{label}</dt>
          <dd>
            <bdi>{value}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );

  // This page is the one the layout shift was measured on: its heading and body
  // copy are the largest text on it, so both faces have to be in hand before the
  // first layout or the swap moves the whole body down. The preload lives here
  // and not in the locale layout because a preload on every page made WebKit
  // stop firing the load event on /ar/admin/moderation.
  preload('/fonts/BarlowCondensed-700.woff2', {
    as: 'font',
    type: 'font/woff2',
    crossOrigin: 'anonymous',
  });
  if (locale === 'ar') {
    preload('/fonts/NotoKufiArabic.woff2', {
      as: 'font',
      type: 'font/woff2',
      crossOrigin: 'anonymous',
    });
  }

  return (
    <PageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(ld).replace(
            /[<>&\u2028\u2029]/g,
            (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
          ),
        }}
      />

      <div className="car-toprow">
        <Link className="car-back" href={`/${locale}/cars`}>
          <span aria-hidden="true">‹</span> {t('backResults')}
        </Link>
        <nav className="car-crumbs" aria-label={t('crumbLabel')}>
          <Link href={`/${locale}`}>{t('crumbHome')}</Link>
          <span aria-hidden="true">/</span>
          <Link href={`/${locale}/cars`}>{t('crumbCars')}</Link>
          <span aria-hidden="true">/</span>
          <bdi>{car.make}</bdi>
          <span aria-hidden="true">/</span>
          <bdi>
            {car.model}
            {car.year ? ` (${car.year})` : ''}
          </bdi>
        </nav>
      </div>

      <div className="car-body">
        <CarGallery
          photos={
            car.photos.length ? car.photos : car.photo ? [{ photo: car.photo, alt: car.alt }] : []
          }
          displayed={isDisplayed(display, ASSET_CARS)}
          make={car.make}
          model={car.model}
          missingLabel={t('galleryMissing')}
          fallbackAlt={car.alt}
          galleryLabel={t('galleryLabel')}
          photoLabelTemplate={t.raw('galleryPhoto') as string}
          countLabel={t('galleryCount', { count: car.photos.length })}
          illustrativeNote={car.photo || car.photos.length ? t('illustrative') : null}
        />

        <aside className="car-rail" aria-label={t('railLabel')}>
          <div className="car-badges">
            <span className="car-pill car-pill-make">
              <bdi>{car.make}</bdi>
            </span>
            {car.year ? (
              <span className="car-pill" dir="ltr">
                {car.year}
              </span>
            ) : null}
            {bodyPill ? <span className="car-pill">{bodyPill}</span> : null}
            {badge ? <span className="car-pill car-pill-source">✓ {t(badge)}</span> : null}
          </div>
          <div className="car-head">
            <h1>
              <bdi>
                {car.make} {car.model}
              </bdi>
              {car.year ? (
                <>
                  {' '}
                  <span className="car-year" dir="ltr">
                    ({car.year})
                  </span>
                </>
              ) : null}
            </h1>
          </div>
          <p className="car-sub">
            {[t('by', { make: car.make }), car.trim, spec('body', car.body), spec('fuel', car.fuel)]
              .filter(Boolean)
              .join(' · ')}
          </p>

          {headStats.length ? (
            <ul className="car-head-stats">
              {headStats.map((stat) => (
                <li key={stat.label}>
                  <FactIcon name={stat.icon} />
                  <b>
                    <bdi>{stat.value}</bdi>
                  </b>
                  <span>{stat.label}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="car-head-actions">
            <Link className="btn ghost" href={compareHref(locale, [car.id])}>
              {ui('carActionsCompare')}
            </Link>
            <Link
              className="btn primary"
              href={`/${locale}/studio?car=${studioModelForBody(car.body)}`}
            >
              {t('customize')}
            </Link>
            <ShareButton
              title={car.alt}
              labels={{ share: ui('share'), shareCopied: ui('shareCopied') }}
            />
          </div>
          <p className="car-rail-line">{t('studioGenericNote')}</p>

          <h2 className="car-rail-title">{t('quickInfo')}</h2>
          {factGrid(
            [
              [t('year'), car.year == null ? '—' : String(car.year), 'year'],
              [t('trim'), car.trim ?? '—', 'trim'],
              [t('body'), stated(spec('body', car.body)), 'body'],
              [t('fuel'), stated(spec('fuel', car.fuel)), 'fuel'],
              [
                t('power'),
                car.powerHp == null ? t('unknown') : `${car.powerHp} ${ui('unitHp')}`,
                'trim',
              ],
            ] as [string, string, string][],
            true,
          )}
          {siblingsAvailable ? (
            <>
              <h2 className="car-rail-title">{t('trims')}</h2>
              <ul className="car-trims">
                {trimRows.map((r) => (
                  <li key={r.id}>
                    {r.id === car.id ? (
                      <span aria-current="true">
                        <bdi>{r.trim ?? '—'}</bdi>
                      </span>
                    ) : (
                      <Link href={`/${locale}/cars/${r.id}`}>
                        <bdi>{r.trim ?? '—'}</bdi>
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
              <a className="car-differences-link" href="#car-differences">
                {t('differences')}
              </a>
            </>
          ) : null}
          <div className="car-actions">
            {/* The garage is a branch-review surface: while its flag is open
                this leads to the garage search that saves the car to the
                account; while closed it is shown disabled with the reason,
                never a button that leads nowhere. */}
            <GarageGate
              href={garageAddHref(locale, car)}
              label={t('addGarage')}
              openNote={t('garageOpenNote')}
              closedNote={t('garageNote')}
            />
          </div>
          <p className="car-rail-line">
            {FEATURES.DEALERS ? <Link href={`/${locale}/dealers`}>{t('dealersCta')}</Link> : null}
          </p>
        </aside>
      </div>

      <nav className="car-sectionbar" aria-label={t('sectionNav')}>
        <span className="car-sectionbar-thumb" aria-hidden="true">
          <VehiclePhoto
            assetId={ASSET_CARS}
            displayed={isDisplayed(display, ASSET_CARS)}
            photo={car.photo}
            alt=""
            make={car.make}
            model={car.model}
            missingLabel={t('galleryMissing')}
          />
        </span>
        <b>
          <bdi>
            {car.make} {car.model}
          </bdi>
        </b>
        <a href="#car-details">{t('details')}</a>
        <a href="#car-features">{t('features')}</a>
        <a href="#car-dimensions">{t('dimensions')}</a>
        {siblingsAvailable ? <a href="#car-differences">{t('differences')}</a> : null}
        {similar.length ? <a href="#car-similar">{t('similar')}</a> : null}
      </nav>

      {tiles.length ? (
        <ul className="car-tiles" data-count={tiles.length}>
          {tiles.map((tile) => (
            <li key={tile.label}>
              <b dir="ltr">
                {tile.value}
                <small>{tile.unit}</small>
              </b>
              <span>{tile.label}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <section className="car-section" id="car-details" aria-labelledby="car-details-title">
        <div className="car-section-head">
          <h2 id="car-details-title">{t('specsFull')}</h2>
          <p>{t('specsFullNote', { car: car.alt })}</p>
        </div>
        {specCards.length ? (
          <div className="car-spec-grid">
            {specCards.map((card) => (
              <article
                key={card.key}
                className="car-spec-card"
                id={card.key === 'features' ? 'car-features' : undefined}
                aria-labelledby={`car-spec-${card.key}`}
              >
                <h3 id={`car-spec-${card.key}`}>
                  <span className="car-spec-icon" aria-hidden="true">
                    <FactIcon name={card.icon} />
                  </span>
                  {card.title}
                </h3>
                <dl className="car-spec-rows">
                  {card.rows.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>
                        <bdi>{value}</bdi>
                      </dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
            {/* Dimensions & weight sits in the same grid; its figures are the
                blueprint's own plus the remaining documented dimension rows. */}
            <article className="car-spec-card" aria-labelledby="car-spec-dimensions">
              <h3 id="car-spec-dimensions">
                <span className="car-spec-icon" aria-hidden="true">
                  <FactIcon name="trim" />
                </span>
                {t('dimensionsWeight')}
              </h3>
              <dl className="car-spec-rows">
                {blueprint.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      {value != null ? (
                        <bdi dir="ltr">{`${value} ${t('unitMm')}`}</bdi>
                      ) : (
                        t('unknown')
                      )}
                    </dd>
                  </div>
                ))}
                {dimensionFacts
                  .filter(
                    ([label]) =>
                      ![
                        t('consumption'),
                        t('electricRange'),
                        t('batteryGross'),
                        t('batteryUsable'),
                        t('hydrogenTank'),
                        t('hydrogenRange'),
                        t('octane'),
                        t('fuelTank'),
                      ].includes(label),
                  )
                  .map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>
                        <bdi>{value}</bdi>
                      </dd>
                    </div>
                  ))}
              </dl>
            </article>
          </div>
        ) : (
          <p className="car-none">{t('noFacts')}</p>
        )}
        {!features.length ? (
          <p className="car-none" id="car-features">
            {t('featuresNone')}
          </p>
        ) : null}
      </section>

      <section className="car-section" id="car-dimensions" aria-labelledby="car-dimensions-title">
        <h2 id="car-dimensions-title">{t('dimensions')}</h2>
        {hasBlueprint ? (
          <figure className="car-blueprint">
            {/* Generic transparent blueprint outline with the interior visible,
                as approved: an illustrative drawing, never a photograph or a
                claim about this exact car's shape. Measurement lines carry the
                documented figures beside it; a missing figure reads
                «غير مسجّل» rather than an invented number. */}
            <svg
              className="car-blueprint-car"
              viewBox="0 0 640 250"
              width="640"
              height="250"
              role="img"
              aria-label={t('blueprintNote')}
            >
              <path
                className="bp-body"
                d="M40 178 C38 158 52 146 92 140 L168 132 C206 96 248 74 310 72 L392 72 C446 74 486 104 522 130 L578 140 C604 145 614 156 612 178 L606 196 L540 196 A44 44 0 0 0 452 196 L212 196 A44 44 0 0 0 124 196 L48 196 Z"
              />
              <path
                className="bp-glass"
                d="M196 128 C228 98 262 84 308 82 L322 82 L322 128 Z M336 82 L390 82 C430 84 462 104 492 128 L336 128 Z"
              />
              <g className="bp-interior">
                <path d="M238 128 L238 104 Q238 96 248 96 L262 96 Q272 96 272 106 L272 128 M232 128 L286 128" />
                <path d="M392 128 L392 104 Q392 96 402 96 L416 96 Q426 96 426 106 L426 128 M386 128 L440 128" />
                <circle cx="300" cy="116" r="13" />
                <path d="M300 116 L322 128 M150 150 L520 150" />
              </g>
              <g className="bp-wheel">
                <circle cx="168" cy="196" r="34" />
                <circle cx="168" cy="196" r="15" />
                <circle cx="496" cy="196" r="34" />
                <circle cx="496" cy="196" r="15" />
              </g>
              <g className="bp-measure">
                <path d="M40 238 L612 238 M40 232 L40 244 M612 232 L612 244" />
                <path d="M168 218 L496 218 M168 212 L168 224 M496 212 L496 224" />
                <path d="M628 72 L628 230 M622 72 L634 72 M622 230 L634 230" />
              </g>
            </svg>
            <figcaption className="car-blueprint-rows">
              {blueprint.map(([label, value]) => (
                <div key={label} className="car-blueprint-row">
                  <span>{label}</span>
                  <span className="car-blueprint-line" aria-hidden="true">
                    {value != null ? (
                      <span style={{ width: `${Math.round((value / blueprintMax) * 100)}%` }} />
                    ) : null}
                  </span>
                  {value != null ? (
                    <b dir="ltr">{`${value} ${t('unitMm')}`}</b>
                  ) : (
                    <b>{t('unknown')}</b>
                  )}
                </div>
              ))}
              <p className="car-blueprint-note">{t('blueprintNote')}</p>
            </figcaption>
          </figure>
        ) : (
          <p className="car-none">{t('dimensionsUnavailable')}</p>
        )}
      </section>

      {siblingsAvailable ? (
        <section
          className="car-section"
          id="car-differences"
          aria-labelledby="car-differences-title"
        >
          <h2 id="car-differences-title">{t('differences')}</h2>
          {differences.length ? (
            <div className="car-diff-wrap">
              <table className="car-diff">
                <thead>
                  <tr>
                    <th scope="col">{t('field')}</th>
                    {trimRows.map((r) => (
                      <th key={r.id} scope="col">
                        <bdi>{r.trim ?? '—'}</bdi>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {differences.map(([label, values]) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      {values.map((value, index) => (
                        <td key={trimRows[index].id}>
                          <bdi>{value}</bdi>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="car-none">{t('noDifferences')}</p>
          )}
        </section>
      ) : null}

      {/* No "latest changes" section: no record carries a change history, so
          the section was permanently empty on every car. It returns only
          with a real data source behind it. */}
      <section className="car-studio-banner" aria-labelledby="car-studio-banner-title">
        <span className="car-studio-banner-mark" aria-hidden="true">
          3D
        </span>
        <div>
          <h2 id="car-studio-banner-title">{t('studioBannerTitle')}</h2>
          <p>{t('studioBannerBody')}</p>
          <p className="car-studio-banner-note">{t('studioGenericNote')}</p>
        </div>
        <Link
          className="btn car-studio-banner-cta"
          href={`/${locale}/studio?car=${studioModelForBody(car.body)}`}
        >
          {t('studioBannerCta')}
        </Link>
      </section>

      {similar.length ? (
        <section className="car-similar" id="car-similar" aria-labelledby="similar-title">
          <h2 id="similar-title">{t('similar')}</h2>
          <ul className="car-sim">
            {similar.map((x) => (
              <li key={x.id}>
                <Link className="car-sim-row" href={`/${locale}/cars/${x.id}`}>
                  <span className="car-sim-thumb">
                    <VehiclePhoto
                      assetId={ASSET_CARS}
                      displayed={isDisplayed(display, ASSET_CARS)}
                      photo={vehiclePhoto(x, display)}
                      alt={`${x.make} ${x.model}`}
                      make={x.make}
                      model={x.model}
                      missingLabel={ui('noImage')}
                    />
                  </span>
                  <span className="car-sim-body">
                    <b>
                      <bdi>
                        {x.make} {x.model}
                      </bdi>
                    </b>
                    <span className="car-sim-meta">
                      {[
                        x.powerHp != null ? `${x.powerHp} ${ui('unitHp')}` : null,
                        /* The approved label, not the page's own body_* strings: those
                           still say «دفع رباعي» for SUV, which is a drivetrain. spec()
                           also isolates it the same way the facts row does. */
                        spec('body', x.bodyStyle),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    <span className="car-sim-view">{t('similarView')}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Provenance lives at the foot of the page, not in the body: the reference
          has no sources section, but every figure here has to be checkable. */}
      {car.sources.length ? (
        <details className="car-provenance">
          <summary>{t('dataSources')}</summary>
          <ul>
            {car.sources.map((s) => (
              <li key={s.url ?? s.name}>
                <SourceLink
                  name={s.name}
                  url={s.url}
                  retrieved={
                    s.retrievedAt ? `${t('retrieved')} ${s.retrievedAt.slice(0, 10)}` : undefined
                  }
                />
              </li>
            ))}
          </ul>
        </details>
      ) : (
        /* No recorded source is a fact about the record, so the page states it instead
           of drawing nothing: an absent section reads as "this car has no provenance to
           show", which is the wrong impression. It does not say the maker published
           nothing - we have no evidence about that. */
        <p className="car-none car-provenance-none">{t('noSource')}</p>
      )}
    </PageShell>
  );
}
