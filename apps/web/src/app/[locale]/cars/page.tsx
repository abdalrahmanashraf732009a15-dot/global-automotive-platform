import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { listVehicles } from '@/lib/api';
import { Badge, LevelBadge } from '@gap/ui';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'cars' });
  const home = (await import(`../../../../messages/${locale}.json`)).default as {
    home: { lead: string };
  };
  return {
    title: t('title'),
    // explicit, not inherited from the layout: CI Lighthouse (streaming
    // metadata) must see a meta description on this route.
    description: home.home.lead,
    alternates: { canonical: `/${locale}/cars`, languages: { ar: '/ar/cars', en: '/en/cars' } },
  };
}

export default async function Cars({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ make?: string }>;
}) {
  const { locale } = await params;
  const { make } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('cars');
  const { items, total } = await listVehicles(make);
  const makes = [...new Set((await listVehicles()).items.map((v) => v.make))];
  return (
    <>
      <h1>{t('title')}</h1>
      <p>{t('count', { count: total })}</p>
      <nav aria-label={t('make')}>
        <Link className="badge" href={`/${locale}/cars`}>
          {t('all')}
        </Link>
        {makes.map((m) => (
          <Link
            key={m}
            className="badge"
            href={`/${locale}/cars?make=${encodeURIComponent(m.toLowerCase())}`}
          >
            {m}
          </Link>
        ))}
      </nav>
      {items.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <ul className="grid">
          {items.map((v) => (
            <li key={v.id}>
              <Link className="card" href={`/${locale}/cars/${v.id}`}>
                <h2 dir="ltr" style={{ margin: 0 }}>
                  {v.year} {v.make} {v.model}
                </h2>
                <p dir="ltr" style={{ margin: '4px 0' }}>
                  {v.trim}
                </p>
                <LevelBadge level={v.contentLevel} label={t('level', { level: v.contentLevel })} />{' '}
                <Badge tone="verified">{t('verified')}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
