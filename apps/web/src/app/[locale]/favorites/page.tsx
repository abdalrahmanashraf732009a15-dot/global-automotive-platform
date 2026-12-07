import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { NextIntlClientProvider } from 'next-intl';
import { FavoritesList } from '@/components/werks/FavoritesList';
import { MobileTabBar } from '@/components/werks/MobileTabBar';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'favorites' });
  return {
    title: t('title'),
    description: t('lede'),
    alternates: {
      canonical: `/${locale}/favorites`,
      languages: { ar: '/ar/favorites', en: '/en/favorites' },
    },
  };
}

/* The favourites list the owner's catalogue reference asks for in its bottom
   bar. The site has no accounts, so the list lives in the visitor's own
   browser; the page says that in as many words. */
export default async function Favorites({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('favorites');
  return (
    <PageShell>
      <div className="cat-body">
        <h1 className="fav-title">{t('title')}</h1>
        <p className="fav-lede">{t('lede')}</p>
        <p className="cat-note">{t('local')}</p>
        <NextIntlClientProvider
          messages={{
            favorites: (await import(`../../../../messages/${locale}.json`)).default.favorites,
          }}
        >
          <FavoritesList locale={locale} />
        </NextIntlClientProvider>
      </div>
      <MobileTabBar locale={locale} active="favorites" />
    </PageShell>
  );
}
