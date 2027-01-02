import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import CompareFromParams from '@/components/CompareFromParams';
import PageShell from '@/components/PageShell';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'studio' });
  /* The canonical and the hreflang pair are the page's own, not the locale
     root's: without them this URL inherited `/ar` as its canonical and declared
     itself a duplicate of the home page. */
  return {
    description: t('compare.description'),
    alternates: {
      canonical: `/${locale}/studio/compare`,
      languages: { ar: '/ar/studio/compare', en: '/en/studio/compare' },
    },
  };
}

/**
 * Standard 3: two saved builds side by side. ?a= and ?b= are build ids; with either
 * missing there is nothing to compare and the page says so instead of guessing.
 *
 * The ids are read in the browser (CompareFromParams) rather than here, so this page has
 * no dynamic input and prerenders. A prerendered page keeps its <title> and
 * <meta name="description"> in <head>; a dynamically rendered one streams them into
 * <body>, where Lighthouse's meta-description audit and HTML-limited bots never see them
 * - the Arabic compare page scored 0.91 for exactly that, while its English twin, which
 * won the same race, scored 1.00.
 */
export default async function StudioCompare({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('studio');
  const labels = {
    title: t('compare.title'),
    changed: t('compare.changed'),
    same: t('compare.same'),
    none: t('compare.none'),
    loading: t('compare.loading'),
    loadError: t('compare.loadError'),
    retry: t('compare.retry'),
    slot: t('compare.slot'),
    buildA: t('compare.buildA'),
    buildB: t('compare.buildB'),
    slots: t.raw('compare.slots') as Record<string, string>,
    states: {
      changed: t('compare.states.changed'),
      same: t('compare.states.same'),
      only_in_a: t('compare.states.only_in_a'),
      only_in_b: t('compare.states.only_in_b'),
    },
  };
  return (
    <PageShell>
      <h1>{t('compare.title')}</h1>
      <CompareFromParams labels={labels} />
    </PageShell>
  );
}
