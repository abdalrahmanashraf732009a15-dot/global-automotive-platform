import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getVehicle, listVehicles } from '@/lib/api';
import { catalogueModels, modelById, modelSpecs } from '@/lib/catalogue';
import ModelView from '@/components/ModelView';
import { SourceLink } from '@gap/ui';
import PageShell from '@/components/PageShell';
import { CarSpecTabs, type SpecTab } from '@/components/werks/CarSpecTabs';
import { creditFor, photoForVehicle, photoManifest } from '@/lib/car-photos';

type P = { params: Promise<{ locale: string; id: string }> };

// Static generation with 60s revalidation: metadata must be in the initial
// <head> (a slow async generateMetadata gets streamed into <body>, which
// Lighthouse and crawlers do not count). CI builds the web app with the API
// already running; unknown ids still render on demand (dynamicParams default).
export const revalidate = 60;
export async function generateStaticParams() {
  const { items } = await listVehicles();
  /* The catalogue's own ids come from the dataset, not the API: one id per model,
     because the catalogue now shows one card per model. */
  const modelIds = catalogueModels().map((m) => m.id);
  /* Only real string ids become paths. The API list and the dataset are two
     sources and either can hand back a hole (an item without an id, a model file
     that failed to parse); a hole here is a build error, so it is dropped. */
  const ids = [...new Set([...items.map((v) => v.id), ...modelIds])].filter(
    (id): id is string => typeof id === 'string' && id.length > 0,
  );
  return ids.flatMap((id) => [
    { locale: 'ar', id },
    { locale: 'en', id },
  ]);
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, id } = await params;
  const model = modelById(id);
  if (model) {
    const title = `${model.year ? `${model.year} ` : ''}${model.make} ${model.model}`;
    return {
      title,
      alternates: {
        canonical: `/${locale}/cars/${id}`,
        languages: { ar: `/ar/cars/${id}`, en: `/en/cars/${id}` },
      },
    };
  }
  const v = await getVehicle(id);
  if (!v) return {};
  const title = `${v.year} ${v.make} ${v.model}`;
  return {
    title,
    // No page-level description: this generateMetadata awaits the API, so Next
    // streams it and the meta tag lands in <body>, where Lighthouse (and some
    // crawlers) do not count it. The layout's description stays in <head>.
    alternates: {
      canonical: `/${locale}/cars/${id}`,
      languages: { ar: `/ar/cars/${id}`, en: `/en/cars/${id}` },
    },
  };
}

/* The three brand marks and the three car photographs cut from the owner's own
   catalogue mockup. Anything else has no mark and no photograph: the page shows
   the make in type and leaves the hero picture out rather than inventing one. */
const LOGOS: Record<string, string> = {
  ford: '/images/catalog/logo-ford.png',
  mazda: '/images/catalog/logo-mazda.png',
  honda: '/images/catalog/logo-honda.png',
};

function ownerPhoto(make: string, model: string): string | undefined {
  const k = `${make} ${model}`.toLowerCase();
  if (k.includes('mustang')) return '/images/catalog/mustang.jpg';
  if (k.includes('mx-5') || k.includes('mx5') || k.includes('miata'))
    return '/images/catalog/mx5.jpg';
  if (k.includes('civic')) return '/images/catalog/civic.jpg';
  return undefined;
}

export default async function Car({
  params,
  searchParams,
}: P & { searchParams: Promise<{ trim?: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  /* A dataset model renders from the dataset; anything else keeps the API path
     below untouched. */
  const model = modelById(id);
  if (model) {
    const { trim } = await searchParams;
    const requested = Number(trim ?? 0);
    const trimIndex =
      Number.isInteger(requested) && requested >= 0 && requested < model.trims.length
        ? requested
        : 0;
    return (
      <ModelView
        locale={locale}
        model={model}
        specs={modelSpecs(id, trimIndex)}
        trimIndex={trimIndex}
      />
    );
  }
  const v = await getVehicle(id);
  if (!v) notFound();
  const t = await getTranslations('car');
  /* A field can come back as a nested record (the API types the engine as a
     bag of values). Printing the object would crash the render, so a record is
     reduced to its own name or code, and anything else is written out as not
     published rather than shown as [object Object]. */
  const val = (x: unknown): string => {
    if (x === null || x === undefined) return t('unknown');
    if (typeof x === 'object') {
      const o = x as Record<string, unknown>;
      const named = o.name ?? o.code;
      return typeof named === 'string' ? named : t('unknown');
    }
    return String(x);
  };
  const e = v.engine ?? {};
  const d = v.dimensions ?? {};

  /* Every row is a field of the record. The four the manufacturer did not
     publish are listed with that written out, exactly as the reference does,
     rather than dropped so the card looks fuller. */
  const basics: SpecTab = {
    id: 'basics',
    label: t('tabBasics'),
    rows: [
      { label: t('power'), value: val(e.powerHp) },
      { label: t('torque'), value: val(e.torqueNm) },
      { label: t('displacement'), value: val(e.displacementCc) },
      { label: t('cylinders'), value: val(e.cylinders) },
      { label: t('transmission'), value: val(v.transmission) },
      { label: t('drive'), value: val(v.drivetrain) },
      { label: t('fuel'), value: val(e.fuelEconomy) },
      { label: t('fuelTank'), value: val(d.fuelTankL) },
    ],
  };
  const dims: SpecTab = {
    id: 'dims',
    label: t('tabDims'),
    rows: [
      { label: t('length'), value: val(d.lengthMm) },
      { label: t('width'), value: val(d.widthMm) },
      { label: t('height'), value: val(d.heightMm) },
      { label: t('wheelbase'), value: val(d.wheelbaseMm) },
    ],
  };
  /* The engine object carries fields the basics tab does not show. Each one gets a
     translated label: the raw API key is never printed to a reader. These are the keys
     the API really returns (apps/api/src/vehicles/vehicles.service.ts). */
  const engineFields: string[][] = [
    ['name', t('engName')],
    ['layout', t('engLayout')],
    ['aspiration', t('engAspiration')],
    ['fuelType', t('engFuelType')],
    ['powerKw', t('engPowerKw')],
    ['maxRpm', t('engMaxRpm')],
    ['emissionsStandard', t('engEmissions')],
  ];
  const engineTab: SpecTab = {
    id: 'engine',
    label: t('tabEngine'),
    rows: engineFields
      .filter(([k]) => e[k] !== null && e[k] !== undefined)
      .map(([k, label]) => ({ label, value: val(e[k]) })),
    empty: t('engineEmpty'),
  };
  const features: SpecTab = {
    id: 'features',
    label: t('tabFeatures'),
    rows: [],
    empty: t('featuresEmpty'),
  };

  const photo = ownerPhoto(v.make, v.model) ?? photoForVehicle(photoManifest(), v);
  const credit = photo ? creditFor(photo) : undefined;
  const logo = LOGOS[v.make.toLowerCase()];

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: `${v.year} ${v.make} ${v.model}`,
    brand: { '@type': 'Brand', name: v.make },
    model: v.model,
    vehicleModelDate: String(v.year),
  };

  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />

      <section className="car-hero">
        {photo ? (
          <div className="car-hero-media">
            {/* the whole car, roof to wheels: fitted inside the box, never
                cropped, on the same near-black as the band */}
            <img src={photo} alt={`${v.make} ${v.model} ${v.year}`} />
          </div>
        ) : null}
        {credit ? (
          <p className="car-credit">
            {t('photoCredit', { author: credit.author, license: credit.license })}{' '}
            <a href={credit.sourceUrl} target="_blank" rel="noreferrer noopener">
              {credit.sourceUrl}
            </a>
          </p>
        ) : null}
        <div className="car-hero-copy">
          <p className="crumb">
            <Link href={`/${locale}/cars`}>{t('back')}</Link>
          </p>
          <h1>
            <bdi>
              {v.year} {v.make} {v.model}
            </bdi>
          </h1>
          <p className="car-sub">{t('subtitle')}</p>
        </div>
      </section>

      <div className="car-body">
        <CarSpecTabs tabs={[basics, dims, engineTab, features]} />

        <aside className="brand-card">
          {logo ? (
            <img className="brand-mark" src={logo} alt={v.make} />
          ) : (
            <p className="brand-name">
              <bdi>{v.make}</bdi>
            </p>
          )}
          <p className="brand-line">
            <bdi>
              {v.make} {v.model} {v.year}
            </bdi>
          </p>
          <ul className="brand-facts">
            {v.trim ? (
              <li>
                <bdi>{v.trim}</bdi>
              </li>
            ) : null}
            {v.market ? (
              <li>
                <bdi>{v.market}</bdi>
              </li>
            ) : null}
            {v.bodyStyle ? (
              <li>
                <bdi>{v.bodyStyle}</bdi>
              </li>
            ) : null}
          </ul>
          {/* The record carries no catalogue PDF, so this points at the sources
              it does carry instead of offering a download that would not exist. */}
          <a className="car-cta" href="#sources">
            {t('sourcesCta')}
          </a>
        </aside>
      </div>

      <section id="sources" className="source-card" aria-labelledby="sources-title">
        <h2 id="sources-title">{t('sources')}</h2>
        {v.sources.length === 0 ? (
          <p>{t('noSources')}</p>
        ) : (
          <ul>
            {v.sources.map((s) => (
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
        )}
      </section>
    </PageShell>
  );
}
