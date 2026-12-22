import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import { PartStatusBadge } from '@/components/PartStatusBadge';
import { StateBlock } from '@/components/StateBlock';
import { listPartBrands, listPartCategories, listParts } from '@/lib/api';

export const revalidate = 60;

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'parts' });
  return {
    title: t('title'),
    description: t('lead'),
    alternates: { canonical: `/${locale}/parts`, languages: { ar: '/ar/parts', en: '/en/parts' } },
  };
}

/**
 * The parts list. Only published parts reach this page, because the API only
 * returns published parts: there is no filtering here, and no row is hidden in
 * the markup. The filters offered are the ones the API says a published part
 * carries, so a value in the list cannot point at something the list would not
 * show.
 */
export default async function PartsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ brand?: string; category?: string }>;
}) {
  const { locale } = await params;
  const { brand, category } = await searchParams;
  const t = await getTranslations({ locale, namespace: 'parts' });
  const [parts, brands, categories] = await Promise.all([
    listParts({ brand, category }),
    listPartBrands(),
    listPartCategories(),
  ]);

  const href = (next: { brand?: string; category?: string }) => {
    const qs = new URLSearchParams();
    if (next.brand) qs.set('brand', next.brand);
    if (next.category) qs.set('category', next.category);
    const s = qs.toString();
    return `/${locale}/parts${s ? `?${s}` : ''}`;
  };

  return (
    <PageShell>
      <h1>{t('title')}</h1>
      <p>{t('lead')}</p>

      <nav aria-label={t('filters')}>
        <p>{t('brand')}</p>
        <ul>
          <li>
            <Link href={href({ category })} aria-current={brand ? undefined : 'page'}>
              {t('allBrands')}
            </Link>
          </li>
          {brands.map((option) => (
            <li key={option.slug}>
              <Link
                href={href({ brand: option.slug, category })}
                aria-current={brand === option.slug ? 'page' : undefined}
              >
                {option.name} ({option.parts})
              </Link>
            </li>
          ))}
        </ul>
        <p>{t('category')}</p>
        <ul>
          <li>
            <Link href={href({ brand })} aria-current={category ? undefined : 'page'}>
              {t('allCategories')}
            </Link>
          </li>
          {categories.map((option) => (
            <li key={option.code}>
              <Link
                href={href({ brand, category: option.code })}
                aria-current={category === option.code ? 'page' : undefined}
              >
                {option.name} ({option.parts})
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {parts.items.length === 0 ? (
        <StateBlock
          kind="empty"
          title={t('emptyTitle')}
          body={brand || category ? t('emptyFiltered') : t('emptyCatalogue')}
        />
      ) : (
        <ul>
          {parts.items.map((part) => (
            <li key={part.id}>
              <Link href={`/${locale}/parts/${part.slug}`}>{part.name}</Link>
              <p>
                {part.brandName} · {part.categoryName} · {part.sku}
              </p>
              {part.verificationStatus === 'unverified' ? (
                <PartStatusBadge label={t('notVerified')} />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}
