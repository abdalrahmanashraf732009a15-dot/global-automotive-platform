import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ContentPage } from '@/components/ContentPage';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.privacy' as never });
  return { title: t('title' as never), description: t('lead' as never) };
}

export default async function Privacy({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'pages.privacy' as never });
  return (
    <ContentPage
      locale={locale}
      title={t('title' as never)}
      lead={t('lead' as never)}
      sections={t.raw('sections' as never) as { h: string; p: string }[]}
    />
  );
}
