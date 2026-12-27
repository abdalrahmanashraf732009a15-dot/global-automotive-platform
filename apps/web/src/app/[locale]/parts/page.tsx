import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import { PartStatusBadge } from '@/components/PartStatusBadge';
import { StateBlock } from '@/components/StateBlock';
import { loadParts } from '@/lib/parts-catalogue';
import { categoryNameKey, genericNameKey, normaliseCategoryCode } from '@/lib/part-labels';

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

/** One page of the list. The API's own ceiling is 24 for this route, and the page
 *  asks for exactly that so the pager's arithmetic matches what came back. */
const PAGE_SIZE = 24;

/** The catalogue stores two conventions for a category code - `air-filter` and
 *  `LIGHT_BULB` - so the label is looked up by the normalised code and the stored
 *  name is the fallback. Brand and part names are trade names and are printed as
 *  stored in both languages. */
const categoryKey = normaliseCategoryCode;

/** A mark per category, drawn from the code. It is a placeholder for a photograph
 *  the catalogue does not have: every published part answers `hasImage: false`
 *  today, and a row with no picture at all reads as a broken row. */
function CategoryMark({ code }: { code: string }) {
  const key = categoryKey(code);
  const shape =
    key === 'battery'
      ? 'M4 8h13v8H4zM17 11h2v2h-2M7 6v2M12 6v2'
      : key === 'light-bulb' || key === 'lambda-sensor'
        ? 'M12 3a5 5 0 0 1 3 9v2H9v-2a5 5 0 0 1 3-9zM9 17h6M10 20h4'
        : key === 'spark-plug'
          ? 'M9 3h6v4H9zM10 7h4v6h-4zM11 13v3h2v-3M8 19h8'
          : key === 'brake-pad'
            ? 'M4 7h12a4 4 0 0 1 0 10H4zM16 9v6'
            : key === 'shock-absorber'
              ? 'M12 3v4M8 7h8v10H8zM12 17v4M9 9h6M9 15h6'
              : key === 'mounting-kit' || key === 'protection-kit'
                ? 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z'
                : 'M5 5h14v14H5zM5 11h14M10 5v6';
  return (
    <span className="part-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width={28} height={28} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
        <path d={shape} />
      </svg>
    </span>
  );
}

/**
 * The parts list. Only published parts reach this page, because the API only
 * returns published parts: there is no filtering here, and no row is hidden in
 * the markup. The filters offered are the ones the API says a published part
 * carries, so a value in the list cannot point at something the list would not
 * show.
 *
 * The whole filtered list is reachable: the page asks the API for 24 rows at a
 * time and draws a pager, so the 6,085 published parts are all one click apart
 * rather than the first 24 and nothing else.
 *
 * The read goes to the API from the server (`@/lib/parts-catalogue`), with no web
 * route in between. When the API cannot answer - a route it does not serve yet, an
 * outage, a request that ran out of time - the page says which of those happened
 * instead of answering 500 or pretending the catalogue is empty.
 */
export default async function PartsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ brand?: string; category?: string; page?: string }>;
}) {
  const { locale } = await params;
  const { brand, category, page: pageParam } = await searchParams;
  const t = await getTranslations({ locale, namespace: 'parts' });
  const states = await getTranslations({ locale, namespace: 'states' });

  const page = Math.max(1, Number.parseInt(pageParam ?? '1', 10) || 1);
  const skip = (page - 1) * PAGE_SIZE;
  const loaded = await loadParts({ brand, category, take: PAGE_SIZE, skip });

  const href = (next: { brand?: string; category?: string; page?: number }) => {
    const qs = new URLSearchParams();
    if (next.brand) qs.set('brand', next.brand);
    if (next.category) qs.set('category', next.category);
    if (next.page && next.page > 1) qs.set('page', String(next.page));
    const s = qs.toString();
    return `/${locale}/parts${s ? `?${s}` : ''}`;
  };

  if (loaded.state === 'unavailable') {
    return (
      <PageShell>
        <h1>{t('title')}</h1>
        <p>{t('lead')}</p>
        <StateBlock
          kind="unavailable"
          title={loaded.timedOut ? states('timeoutTitle') : states('unavailableTitle')}
          body={loaded.timedOut ? states('timeoutBody') : states('unavailableBody')}
          hint={states('unavailableHint')}
          actions={
            <Link className="btn primary" href={href({ brand, category, page })}>
              {states('retry')}
            </Link>
          }
        />
      </PageShell>
    );
  }

  const { parts, brands, categories } = loaded;

  /* A generic description is translated; a trade designation is printed exactly as
     the maker wrote it. See lib/part-labels.ts. */
  const partName = (name: string) => {
    const key = genericNameKey(name);
    return key && t.has(key as never) ? t(key as never) : name;
  };
  const total = parts.total;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : parts.skip + 1;
  const to = parts.skip + parts.items.length;

  return (
    <PageShell>
      <h1>{t('title')}</h1>
      <p>{t('lead')}</p>

      <nav aria-label={t('filters')} className="part-filters">
        <p className="part-filter-label">{t('brand')}</p>
        <ul className="part-chips">
          <li>
            <Link
              className={brand ? 'part-chip' : 'part-chip is-on'}
              href={href({ category })}
              aria-current={brand ? undefined : 'page'}
            >
              {t('allBrands')}
            </Link>
          </li>
          {brands.map((option) => (
            <li key={option.slug}>
              <Link
                className={brand === option.slug ? 'part-chip is-on' : 'part-chip'}
                href={href({ brand: option.slug, category })}
                aria-current={brand === option.slug ? 'page' : undefined}
              >
                {option.name}
                <span className="part-chip-count">{option.parts.toLocaleString('en-US')}</span>
              </Link>
            </li>
          ))}
        </ul>

        <p className="part-filter-label">{t('category')}</p>
        <ul className="part-chips">
          <li>
            <Link
              className={category ? 'part-chip' : 'part-chip is-on'}
              href={href({ brand })}
              aria-current={category ? undefined : 'page'}
            >
              {t('allCategories')}
            </Link>
          </li>
          {categories.map((option) => {
            const key = categoryNameKey(option.code);
            const label = key && t.has(key as never) ? t(key as never) : option.name;
            /* The API accepts a lowercase code only. The catalogue normalises its
               stored codes now, so this is the guard for a stale or odd row, not a
               workaround: a code the filter cannot address is drawn without a link. */
            const addressable =
              option.code.trim() === option.code.trim().toLowerCase() ? option.code : null;
            /* The API accepts a lowercase code only, and half the catalogue stores
               its codes uppercase (SHOCK_ABSORBER, LIGHT_BULB, ...). A chip for one of
               those would either fail validation or return nothing, so it is drawn
               as a count without a link and says why, rather than as a link that
               cannot keep its promise. */
            return (
              <li key={option.code}>
                {addressable ? (
                  <Link
                    className={category === option.code ? 'part-chip is-on' : 'part-chip'}
                    href={href({ brand, category: option.code })}
                    aria-current={category === option.code ? 'page' : undefined}
                  >
                    {label}
                    <span className="part-chip-count">{option.parts.toLocaleString('en-US')}</span>
                  </Link>
                ) : (
                  <span className="part-chip is-off" title={t('filterUnavailable')}>
                    {label}
                    <span className="part-chip-count">{option.parts.toLocaleString('en-US')}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      {parts.items.length === 0 ? (
        <StateBlock
          kind="empty"
          title={t('emptyTitle')}
          body={brand || category ? t('emptyFiltered') : t('emptyCatalogue')}
        />
      ) : (
        <>
          <p className="part-count">
            {t('showing', {
              from: from.toLocaleString('en-US'),
              to: to.toLocaleString('en-US'),
              total: total.toLocaleString('en-US'),
            })}
          </p>
          <ul className="part-list">
            {parts.items.map((part) => (
              <li key={part.id}>
                <Link href={`/${locale}/parts/${part.slug}`}>
                  <CategoryMark code={part.categoryCode} />
                  <b>{partName(part.name)}</b>
                </Link>
                <p>
                  {part.brandName} ·{' '}
                  {categoryNameKey(part.categoryCode) &&
                  t.has(categoryNameKey(part.categoryCode) as never)
                    ? t(categoryNameKey(part.categoryCode) as never)
                    : part.categoryName}{' '}
                  · {part.sku}
                </p>
                {part.verificationStatus === 'unverified' ? (
                  <PartStatusBadge label={t('notVerified')} />
                ) : null}
              </li>
            ))}
          </ul>

          {pages > 1 ? (
            <nav className="part-pager" aria-label={t('pagination')}>
              {page > 1 ? (
                <Link className="btn ghost" href={href({ brand, category, page: page - 1 })}>
                  {t('previous')}
                </Link>
              ) : null}
              <span>
                {t('pageOf', { page: page.toLocaleString('en-US'), pages: pages.toLocaleString('en-US') })}
              </span>
              {page < pages ? (
                <Link className="btn ghost" href={href({ brand, category, page: page + 1 })}>
                  {t('next')}
                </Link>
              ) : null}
            </nav>
          ) : null}
        </>
      )}
    </PageShell>
  );
}
