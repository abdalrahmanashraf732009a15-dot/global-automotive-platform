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
  const t = await getTranslations({ locale, namespace: 'pages.garage' });
  return { title: t('title'), description: t('lead') };
}

/** My Garage (design page 8). Accounts are out of scope for this phase, so the page explains that nothing is saved rather than showing placeholder cars. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.garage');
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
