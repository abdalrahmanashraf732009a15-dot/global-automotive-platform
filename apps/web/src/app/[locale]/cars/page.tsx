import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { catalogueItems } from '@/lib/catalogue';
import CarsBrowser from '@/components/CarsBrowser';
import PageShell from '@/components/PageShell';
import { MobileTabBar } from '@/components/werks/MobileTabBar';
import { completenessByModel } from '@/lib/completeness';
import { creditsFor } from '@/lib/car-photos';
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

export default async function Cars({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('cars');
  /* The dataset is the catalogue. The API used to return a slice of it, which is
     why the site showed twelve cars while the repository held eighty-two. */
  const items = catalogueItems();
  const completeness = completenessByModel();
  const makes = [...new Set(items.map((v) => v.make))].sort((a, b) => a.localeCompare(b));

  const photos: Record<string, string> = {};
  for (const v of items) if (v.photo) photos[v.id] = v.photo;
  /* A sourced picture carries its author, licence and source wherever it is shown. */
  const credits = creditsFor(photos);
  /* The first card is the page's largest paint. Its file is announced in the head, in the
     WebP the card offers first, so the fetch starts with the document instead of after
     layout has run. Only the first one is preloaded; the rest stay lazy. */
  const firstShown = [...items].filter((v) => photos[v.id]).sort((a, b) => b.year - a.year)[0];
  const firstPhoto = firstShown ? photos[firstShown.id] : undefined;
  const preloadHref = firstPhoto ? (PHOTO_META[firstPhoto]?.webp ?? firstPhoto) : undefined;

  return (
    <PageShell>
      {preloadHref ? (
        <link rel="preload" as="image" href={preloadHref} fetchPriority="high" />
      ) : null}
      {/* The band carries the page title and nothing else: the photograph the mockup
          puts behind it would have to be a licensed car picture, and inventing one is
          the thing this design is not allowed to do. */}
      <section className="v-band">
        <div className="v-band-inner">
          <h1>{t('bandTitle')}</h1>
          <p>{t('bandSubtitle')}</p>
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
        />
      </div>
      <MobileTabBar locale={locale} active="cars" />
    </PageShell>
  );
}
