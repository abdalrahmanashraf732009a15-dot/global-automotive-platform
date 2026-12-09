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
  const t = await getTranslations({ locale, namespace: 'pages.account' });
  return { title: t('title'), description: t('lead') };
}

/** Account settings (design page 11). Accounts are not active, so the settings sections are listed without editable fields that would imply a working feature. */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.account');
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
