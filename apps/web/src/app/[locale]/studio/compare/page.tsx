import { getTranslations, setRequestLocale } from 'next-intl/server';
import BuildCompare from '@/components/BuildCompare';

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
    state: t('compare.state'),
  };
  return (
    <>
      <h1>{t('compare.title')}</h1>
      {a && b ? (
        <BuildCompare a={a} b={b} labels={labels} />
      ) : (
        <p className="note">{t('compare.none')}</p>
      )}
    </>
  );
}
