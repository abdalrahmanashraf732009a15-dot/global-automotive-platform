import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ContentPage } from '@/components/ContentPage';

/**
 * Frequently asked questions, in the same shape as about / privacy / terms:
 * one lead, then headed question-and-answer sections read from
 * messages/<locale>.json (pages.faq), so Arabic and English can never drift
 * apart. The answers state only what the site does today; a section that is
 * not open yet is described as not open yet.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.faq' as never });
  return { title: t('title' as never), description: t('lead' as never) };
}

export default async function Faq({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'pages.faq' as never });
  return (
    <ContentPage
      locale={locale}
      accordion
      title={t('title' as never)}
      lead={t('lead' as never)}
      sections={t.raw('sections' as never) as { h: string; p: string }[]}
    />
  );
}
