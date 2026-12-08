import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import ModificationsStudio from '@/components/ModificationsStudio';
import PageShell from '@/components/PageShell';
import { MobileTabBar } from '@/components/werks/MobileTabBar';
/* The stage used to show a CC BY-SA catalogue photograph and carry its credit. The
   photograph is out of the published build (internal/review/removed-images), so there
   is nothing to credit and no credit prop is passed. */

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'mods' });
  return {
    title: t('title'),
    alternates: {
      canonical: `/${locale}/modifications`,
      languages: { ar: '/ar/modifications', en: '/en/modifications' },
    },
  };
}

export default async function Modifications({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('mods');
  return (
    <PageShell>
      <section className="v-band">
        <div className="v-band-inner">
          <h1>
            {t('title')} <span className="v-tag">{t('preview')}</span>
          </h1>
        </div>
      </section>
      <div className="mods-body">
        <ModificationsStudio locale={locale} />
      </div>
      <MobileTabBar locale={locale} active="modifications" />
    </PageShell>
  );
}
