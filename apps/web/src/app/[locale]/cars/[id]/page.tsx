import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getVehicle, listVehicles } from '@/lib/api';
import { SourceLink } from '@gap/ui';
import PageShell from '@/components/PageShell';
import { CarSpecTabs, type SpecTab } from '@/components/werks/CarSpecTabs';
import { photoManifest } from '@/lib/car-photos';

type P = { params: Promise<{ locale: string; id: string }> };

// Static generation with 60s revalidation: metadata must be in the initial
// <head> (a slow async generateMetadata gets streamed into <body>, which
// Lighthouse and crawlers do not count). CI builds the web app with the API
// already running; unknown ids still render on demand (dynamicParams default).
export const revalidate = 60;
export async function generateStaticParams() {
  const { items } = await listVehicles();
  return items.flatMap((v) => [
    { locale: 'ar', id: v.id },
    { locale: 'en', id: v.id },
  ]);
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, id } = await params;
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

export default async function Car({ params }: P) {
  const { locale, id } = await params;
  setRequestLocale(locale);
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
      { label: t('transmission'), value: val(e.transmission) },
      { label: t('drive'), value: val(e.drive) },
      { label: t('fuel'), value: val(e.fuelEconomy) },
      { label: t('fuelTank'), value: val(e.fuelTankL) },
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
  const used = [
    'powerHp',
    'torqueNm',
    'displacementCc',
    'cylinders',
    'transmission',
    'drive',
    'fuelEconomy',
    'fuelTankL',
  ];
  const engineTab: SpecTab = {
    id: 'engine',
    label: t('tabEngine'),
    rows: Object.entries(e)
      .filter(([k]) => !used.includes(k))
      .map(([k, x]) => ({ label: k, value: val(x) })),
    empty: t('engineEmpty'),
  };
  const features: SpecTab = {
    id: 'features',
    label: t('tabFeatures'),
    rows: [],
    empty: t('featuresEmpty'),
  };

  const photo = ownerPhoto(v.make, v.model) ?? photoManifest()[v.id];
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
