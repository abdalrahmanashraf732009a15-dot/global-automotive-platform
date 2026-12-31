import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import { PartStatusBadge } from '@/components/PartStatusBadge';
import { StateBlock } from '@/components/StateBlock';
import { loadParts } from '@/lib/parts-catalogue';
import { categoryNameKey, genericNameKey } from '@/lib/part-labels';
import { listPartTypes, searchPartOffers } from '@/lib/api';

/** One page of the list. The API's own ceiling is 24 for this route, and the page asks
 *  for exactly that so the pager's arithmetic matches what came back. */
const PAGE_SIZE = 24;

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
 *
 * The whole filtered list is reachable: the page asks the API for 24 rows at a time and
 * draws a pager, so every published part is a click away rather than the first page and
 * nothing else.
 *
 * The read goes to the API from the server (`@/lib/parts-catalogue`), with no web
 * route in between. When the API cannot answer — a route it does not serve yet, an
 * outage, a request that ran out of time — the page says which of those happened
 * instead of answering 500 or pretending the catalogue is empty.
 */
/** The pager, drawn in the site's own button language: two controls a visitor can
 *  see are controls, and a status between them. A control that cannot go anywhere is
 *  drawn disabled rather than removed, so the row keeps its shape and the edge of the
 *  list is visible instead of being a missing element. It is drawn above and below the
 *  list, because 24 rows is a long way to scroll back from. */
function Pager({
  page,
  pages,
  hrefFor,
  t,
}: {
  page: number;
  pages: number;
  hrefFor: (next: { page?: number }) => string;
  t: Awaited<ReturnType<typeof getTranslations>>;
}) {
  const status = t('pageOf', {
    page: page.toLocaleString('en-US'),
    pages: pages.toLocaleString('en-US'),
  });
  return (
    <nav className="part-pager" aria-label={t('pagination')}>
      {page > 1 ? (
        <Link className="btn ghost" href={hrefFor({ page: page - 1 })} rel="prev">
          {t('previous')}
        </Link>
      ) : (
        <span className="btn ghost" aria-disabled="true">
          {t('previous')}
        </span>
      )}
      <span className="part-pager-status">{status}</span>
      {page < pages ? (
        <Link className="btn ghost" href={hrefFor({ page: page + 1 })} rel="next">
          {t('next')}
        </Link>
      ) : (
        <span className="btn ghost" aria-disabled="true">
          {t('next')}
        </span>
      )}
    </nav>
  );
}

export default async function PartsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    brand?: string;
    category?: string;
    page?: string;
    q?: string;
    type?: string;
    carBrand?: string;
    carModel?: string;
    year?: string;
    city?: string;
    condition?: string;
  }>;
}) {
  const { locale } = await params;
  const {
    brand,
    category,
    page: pageParam,
    q,
    type,
    carBrand,
    carModel,
    year,
    city,
    condition,
  } = await searchParams;
  const market = await getTranslations({ locale, namespace: 'partsMarket' });
  const searching = Boolean(q || type || carBrand || carModel || year || city || condition);
  const [partTypes, offers] = await Promise.all([
    listPartTypes().catch(() => []),
    searching
      ? searchPartOffers({
          q,
          type,
          carBrand,
          carModel,
          year: year ? Number(year) : undefined,
          city,
          condition,
          take: 24,
        }).catch(() => null)
      : Promise.resolve(null),
  ]);
  const t = await getTranslations({ locale, namespace: 'parts' });
  const states = await getTranslations({ locale, namespace: 'states' });
  const page = Math.max(1, Number.parseInt(pageParam ?? '1', 10) || 1);
  const loaded = await loadParts({
    brand,
    category,
    take: PAGE_SIZE,
    skip: (page - 1) * PAGE_SIZE,
  });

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

  /* A generic description is translated; a trade designation is printed exactly as the
     maker wrote it. See lib/part-labels.ts. */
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

      <section aria-label={market('searchTitle')}>
        <h2>{market('searchTitle')}</h2>
        <p>{market('searchLead')}</p>
        <p>
          <Link className="btn primary" href={`/${locale}/parts/sell`}>
            {market('sellCta')}
          </Link>
        </p>
        <form method="get" action={`/${locale}/parts`}>
          <label>
            {market('q')}
            <input name="q" defaultValue={q ?? ''} placeholder={market('qPlaceholder')} />
          </label>
          <label>
            {market('type')}
            <select name="type" defaultValue={type ?? ''}>
              <option value="">{market('allTypes')}</option>
              {partTypes.map((x) => (
                <option key={x.code} value={x.code}>
                  {locale === 'ar' ? x.nameAr : x.nameEn}
                </option>
              ))}
            </select>
          </label>
          <label>
            {market('carBrand')}
            <input name="carBrand" defaultValue={carBrand ?? ''} />
          </label>
          <label>
            {market('carModel')}
            <input name="carModel" defaultValue={carModel ?? ''} />
          </label>
          <label>
            {market('year')}
            <input name="year" type="number" defaultValue={year ?? ''} />
          </label>
          <label>
            {market('city')}
            <input name="city" defaultValue={city ?? ''} />
          </label>
          <label>
            {market('condition')}
            <select name="condition" defaultValue={condition ?? ''}>
              <option value="">{market('allTypes')}</option>
              <option value="new">{market('new')}</option>
              <option value="used">{market('used')}</option>
            </select>
          </label>
          <button type="submit">{market('search')}</button>
        </form>
        {searching ? (
          offers && offers.items.length ? (
            <>
              <p>{market('offersFound', { count: offers.total })}</p>
              <ul>
                {offers.items.map((offer) => (
                  <li key={offer.id}>
                    <Link href={`/${locale}/parts/offers/${offer.id}`}>{offer.market_name}</Link>
                    <p>
                      {offer.manufacturer} · {offer.part_model} ·{' '}
                      {offer.manufacturer_number ?? offer.oem_number} · {offer.city} ·{' '}
                      <strong>
                        {offer.price_amount} {offer.currency_code}
                      </strong>{' '}
                      · {market('completeness', { score: offer.completeness })} ·{' '}
                      {offer.trustLevel === 'oem'
                        ? market('trustOem')
                        : offer.trustLevel === 'reviewed'
                          ? market('trustReviewed')
                          : market('trustDealerClaim')}
                      {offer.exact_number_match ? ` · ${market('exactNumber')}` : ''} ·{' '}
                      {offer.dealer_slug ? (
                        <Link href={`/${locale}/parts/dealers/${offer.dealer_slug}`}>
                          {offer.dealer_name}
                        </Link>
                      ) : (
                        offer.dealer_name
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <StateBlock kind="empty" title={market('noOffers')} body="" />
          )
        ) : null}
      </section>

      <h2>{market('catalogueTitle')}</h2>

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
          {categories.map((option) => {
            const key = categoryNameKey(option.code);
            const label = key && t.has(key as never) ? t(key as never) : option.name;
            /* The API accepts a lowercase code only (`list-parts.dto.ts` matches
               /^[a-z0-9-]+$/), and part of the catalogue stores its codes uppercase
               (SHOCK_ABSORBER, LIGHT_BULB). A link for one of those would be refused
               or return nothing, so it is drawn as a count with the reason instead of
               as a link that cannot keep its promise. */
            const addressable =
              option.code.trim() === option.code.trim().toLowerCase() ? option.code : null;
            return (
              <li key={option.code}>
                {addressable ? (
                  <Link
                    href={href({ brand, category: addressable })}
                    aria-current={category === addressable ? 'page' : undefined}
                  >
                    {label} ({option.parts})
                  </Link>
                ) : (
                  <span title={t('filterUnavailable')}>
                    {label} ({option.parts})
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
          <p>
            {t('showing', {
              from: from.toLocaleString('en-US'),
              to: to.toLocaleString('en-US'),
              total: total.toLocaleString('en-US'),
            })}
          </p>
          {pages > 1 ? <Pager page={page} pages={pages} hrefFor={href} t={t} /> : null}
          <ul>
            {parts.items.map((part) => {
              const catKey = categoryNameKey(part.categoryCode);
              return (
                <li key={part.id}>
                  <Link href={`/${locale}/parts/${part.slug}`}>{partName(part.name)}</Link>
                  <p>
                    {part.brandName} ·{' '}
                    {catKey && t.has(catKey as never) ? t(catKey as never) : part.categoryName} ·{' '}
                    {part.sku}
                  </p>
                  {part.verificationStatus === 'unverified' ? (
                    <PartStatusBadge label={t('notVerified')} />
                  ) : null}
                </li>
              );
            })}
          </ul>
          {pages > 1 ? <Pager page={page} pages={pages} hrefFor={href} t={t} /> : null}
        </>
      )}
    </PageShell>
  );
}
