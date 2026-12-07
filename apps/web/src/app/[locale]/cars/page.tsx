import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { listVehicles } from '@/lib/api';
import CarsBrowser from '@/components/CarsBrowser';
import PageShell from '@/components/PageShell';
import { MobileTabBar } from '@/components/werks/MobileTabBar';
import { completenessByModel } from '@/lib/completeness';
import { creditsFor, photoForVehicle, photoManifest } from '@/lib/car-photos';
import { PHOTO_META } from '@/lib/photo-meta';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cars' });
  const home = (await import(`../../../../messages/${locale}.json`)).default as {
    home: { lead: string };
  };
  return {
    title: t('title'),
    description: home.home.lead,
    alternates: { canonical: `/${locale}/cars`, languages: { ar: '/ar/cars', en: '/en/cars' } },
  };
}

/* The owner's three car photographs and the three brand marks are cut from his
   own catalogue mockup (2026-12-07) and stay exactly as they are, because he
   asked for that. Any other car takes its picture from the manifest a separate
   sourcing pass lands at public/images/cars/manifest.json (vehicle id to file).
   Until that manifest holds a car, its card carries no picture box at all: he
   rejected every drawn or invented stand-in for a car photograph.
   Rights status of the three mockup pictures is OWNER STATEMENT, NEEDS
   VERIFICATION; see docs/licenses/images.json and docs/licenses/IMAGE-LOG.md. */
const MUSTANG = '/images/catalog/mustang.jpg';
const MX5 = '/images/catalog/mx5.jpg';
const CIVIC = '/images/catalog/civic.jpg';

function photoFor(make: string, model: string): string | undefined {
  const k = `${make} ${model}`.toLowerCase();
  if (k.includes('mustang')) return MUSTANG;
  if (k.includes('mx-5') || k.includes('mx5') || k.includes('miata')) return MX5;
  if (k.includes('civic')) return CIVIC;
  return undefined;
}

const LOGOS: Record<string, string> = {
  ford: '/images/catalog/logo-ford.png',
  mazda: '/images/catalog/logo-mazda.png',
  honda: '/images/catalog/logo-honda.png',
};

export default async function Cars({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('cars');
  const { items } = await listVehicles();
  const completeness = completenessByModel();
  const makes = [...new Set(items.map((v) => v.make))].sort((a, b) => a.localeCompare(b));

  // The sourced photographs first, then the owner's own three on top of them.
  const manifest = photoManifest();
  const photos: Record<string, string> = {};
  for (const v of items) {
    const p = photoFor(v.make, v.model) ?? photoForVehicle(manifest, v);
    if (p) photos[v.id] = p;
  }
  /* A sourced picture carries its author, licence and source wherever it is shown. */
  const credits = creditsFor(photos);
  /* The first card is the page's largest paint. Its file is announced in the head, in the
     WebP the card offers first, so the fetch starts with the document instead of after
     layout has run. Only the first one is preloaded; the rest stay lazy. */
  const firstShown = [...items].filter((v) => photos[v.id]).sort((a, b) => b.year - a.year)[0];
  const firstPhoto = firstShown ? photos[firstShown.id] : undefined;
  const preloadHref = firstPhoto ? (PHOTO_META[firstPhoto]?.webp ?? firstPhoto) : undefined;
  const logos: Record<string, string> = {};
  for (const v of items) {
    const l = LOGOS[v.make.toLowerCase()];
    if (l) logos[v.make.toLowerCase()] = l;
  }

  return (
    <PageShell>
      {preloadHref ? (
        <link rel="preload" as="image" href={preloadHref} fetchPriority="high" />
      ) : null}
      <section className="cat-hero">
        <div>
          <h1>
            {t('heroTitle1')} <span className="accent">{t('heroTitle2')}</span>
          </h1>
          <p>{t('heroLede')}</p>
        </div>
      </section>
      <div className="cat-body">
        <CarsBrowser
          locale={locale}
          items={items}
          makes={makes}
          completeness={completeness}
          photos={photos}
          credits={credits}
          logos={logos}
        />
      </div>
      <MobileTabBar locale={locale} active="cars" />
    </PageShell>
  );
}
