import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  return (
    <>
      <h1>{t('title')}</h1>
      <p>{t('lead')}</p>
      <p>
        <Link className="btn" href={`/${locale}/cars`}>
          {t('cta')}
        </Link>
      </p>
      <p>
        <span className="note">{t('stage')}</span>
      </p>
    </>
  );
}
