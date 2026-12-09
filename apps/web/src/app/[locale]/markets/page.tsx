import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SectionScaffold } from '@/components/SectionScaffold';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.markets' });
  return { title: t('title'), description: t('lead') };
}

/** Markets (design page 4). The market scope is not settled and no market figures are published yet, so the page carries the design structure with an honest empty state. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.markets');
  const groups = t.raw('groups') as { title: string; items: string[] }[];
  const state = t.raw('state') as { title: string; body: string };

  return (
    <SectionScaffold
      title={t('title')}
      lead={t('lead')}
      railTitle={t('railTitle')}
      railGroups={groups}
      railNote={t('railNote')}
      state={{ title: state.title, body: state.body }}
    />
  );
}
