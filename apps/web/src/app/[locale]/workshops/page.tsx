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
  const t = await getTranslations({ locale, namespace: 'pages.workshops' });
  return { title: t('title'), description: t('lead') };
}

/** Workshops and services (design page 6). No workshop table and no ratings exist yet, so the directory says so instead of listing invented workshops. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.workshops');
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
