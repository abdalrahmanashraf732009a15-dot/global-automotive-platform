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
  const t = await getTranslations({ locale, namespace: 'pages.dealers' });
  return { title: t('title'), description: t('lead') };
}

/** Dealers and showrooms (design page 9). No seller is documented in the data, so the directory shows its structure and an empty state. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.dealers');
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
