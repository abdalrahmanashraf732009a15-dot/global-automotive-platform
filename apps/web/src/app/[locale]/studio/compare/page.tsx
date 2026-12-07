import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import BuildCompare from '@/components/BuildCompare';
import PageShell from '@/components/PageShell';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'studio' });
  return { description: t('compare.description') };
}

/**
 * Standard 3: two saved builds side by side. ?a= and ?b= are build ids; with either
 * missing there is nothing to compare and the page says so instead of guessing.
 */
export default async function StudioCompare({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ a?: string; b?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { a, b } = await searchParams;
  const t = await getTranslations('studio');
  const labels = {
    title: t('compare.title'),
    changed: t('compare.changed'),
    same: t('compare.same'),
    none: t('compare.none'),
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
      {a && b ? (
        <BuildCompare a={a} b={b} labels={labels} />
      ) : (
        <p className="note">{t('compare.none')}</p>
      )}
    </PageShell>
  );
}
