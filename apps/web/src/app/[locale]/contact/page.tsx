import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FEATURES } from '@/lib/features';
import { ContentPage } from '@/components/ContentPage';
import { ContactForm } from './ContactForm';

/* The one real, public contact route the project has today. The tracker address is
 * read from the environment so a future support channel can replace it without
 * editing copy; the form above it writes to the API's contact_messages table. */
const ISSUES_URL =
  process.env.NEXT_PUBLIC_ISSUES_URL ??
  'https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/issues';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.contact' as never });
  return { title: t('title' as never), description: t('lead' as never) };
}

export default async function Contact({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!FEATURES.CONTACT) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'pages.contact' as never });
  return (
    <ContentPage
      locale={locale}
      title={t('title' as never)}
      lead={t('lead' as never)}
      sections={t.raw('sections' as never) as { h: string; p: string }[]}
    >
      <section>
        <h2>{t('form.h' as never)}</h2>
        <p>{t('form.lede' as never)}</p>
        <ContactForm />
        <p>
          <a className="btn primary" href={ISSUES_URL} rel="noreferrer noopener" target="_blank">
            {t('issues' as never)}
          </a>
        </p>
      </section>
    </ContentPage>
  );
}
