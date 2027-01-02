import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import { PartStatusBadge } from '@/components/PartStatusBadge';
import { StateBlock } from '@/components/StateBlock';
import { loadParts } from '@/lib/parts-catalogue';
import { categoryNameKey, genericNameKey } from '@/lib/part-labels';
import { listPartTypes, searchPartOffers } from '@/lib/api';
import {
  canonicalPartsPageQuery,
  hasOfferSearch,
  parsePartsFilters,
  partsHref,
} from '@/lib/parts-filters';
import { formatPriceAmount } from '@/lib/money';
import { SearchAutocomplete } from '@/components/SearchAutocomplete';
import { PageHero } from '@/components/ApprovedVisual';
import {
  DEMO_CITY_KEYS,
  DEMO_PART_TYPE_CODES,
  demoPreviewEnabled,
  filterDemoOffers,
} from '@/lib/demo-preview';

/** One page of the list. The API's own ceiling is 24 for this route, and the page asks
 *  for exactly that so the pager's arithmetic matches what came back. */
const PAGE_SIZE = 24;

/** The «expires on» segment for an offer, or nothing when the API's date
    cannot be read: formatting an invalid date throws, and one malformed
    row must not take the whole list down with it. */
function expirySegment(
  value: string | null | undefined,
  locale: string,
  label: (date: string) => string,
): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const formatted = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    dateStyle: 'medium',
  }).format(date);
  return `${label(formatted)} · `;
}

/* Publication and marketplace state are mutable: an ISR copy can keep
   showing an empty catalogue after a part is published, or a sold/suspended
   offer after it leaves the market. This page reads the API per request;
   the parts reads in lib/api.ts are likewise uncached. */
export const dynamic = 'force-dynamic';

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
  hrefFor: (page: number) => string;
  t: Awaited<ReturnType<typeof getTranslations>>;
}) {
  const status = t('pageOf', {
    page: page.toLocaleString('en-US'),
    pages: pages.toLocaleString('en-US'),
  });
  return (
    <nav className="part-pager" aria-label={t('pagination')}>
      {page > 1 ? (
        <Link className="btn ghost" href={hrefFor(page - 1)} rel="prev">
          {t('previous')}
        </Link>
      ) : (
        <span className="btn ghost" aria-disabled="true">
          {t('previous')}
        </span>
      )}
      <span className="part-pager-status">{status}</span>
      {page < pages ? (
        <Link className="btn ghost" href={hrefFor(page + 1)} rel="next">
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
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const raw = await searchParams;
  /* One canonical spelling for both pagers, decided by the same helper
     the parser reads with: `page=1`, `page=002`, `offerPage=-3` and a
     page past the ceiling redirect to the address the shown pages
     actually live at, with every filter carried over untouched. */
  const canonical = canonicalPartsPageQuery(raw);
  if (canonical !== null) {
    redirect(`/${locale}/parts${canonical ? `?${canonical}` : ''}`);
  }
  /* One parsed state for both sections: invalid values are dropped here,
     never forwarded to the API to fail the whole page. */
  const filters = parsePartsFilters(raw);
  const { brand, category, page, q, type, carBrand, carModel, year, city, condition, offerPage } =
    filters;
  const market = await getTranslations({ locale, namespace: 'partsMarket' });
  const v = await getTranslations({ locale, namespace: 'vision' });
  const ui = await getTranslations({ locale, namespace: 'ui' });
  const demo = demoPreviewEnabled();
  const searching = demo || hasOfferSearch(filters);
  const vOther = await getTranslations({
    locale: locale === 'ar' ? 'en' : 'ar',
    namespace: 'vision',
  });
  const demoTypeName = (code: string, loc: string) =>
    loc === locale ? v(`demoPartTypes.${code}` as never) : vOther(`demoPartTypes.${code}` as never);
  const [partTypes, offersLoaded] = await Promise.all([
    demo
      ? Promise.resolve(
          DEMO_PART_TYPE_CODES.map((code) => ({
            code,
            nameAr: demoTypeName(code, 'ar'),
            nameEn: demoTypeName(code, 'en'),
            synonyms: [] as string[],
            guidedFields: [],
          })),
        )
      : listPartTypes().catch(() => null),
    demo
      ? Promise.resolve(
          (() => {
            const cityNames = Object.fromEntries(DEMO_CITY_KEYS.map((k) => [k, v(k as never)]));
            const typeNames = Object.fromEntries(
              DEMO_PART_TYPE_CODES.map((code) => [
                code,
                [demoTypeName(code, 'ar'), demoTypeName(code, 'en')],
              ]),
            );
            const matched = filterDemoOffers(
              {
                q: q || undefined,
                type: type || undefined,
                carBrand: carBrand || undefined,
                carModel: carModel || undefined,
                year: year ? Number(year) : undefined,
                city: city || undefined,
                condition: condition || undefined,
              },
              typeNames,
              cityNames,
            );
            return {
              total: matched.length,
              take: 24,
              skip: (offerPage - 1) * 24,
              items: matched.slice((offerPage - 1) * 24, offerPage * 24).map((offer) => ({
                id: offer.id,
                condition: offer.condition,
                quantity: offer.quantity,
                price_amount: '',
                currency_code: '',
                city: v(offer.cityKey as never),
                pickup_available: offer.pickup,
                delivery_available: offer.delivery,
                warranty: null,
                completeness: 100,
                expires_at: '',
                part_type_code: offer.typeCode,
                market_name: v('demoOfferName', {
                  type: demoTypeName(offer.typeCode, locale),
                  n: offer.variant,
                }),
                manufacturer: v('demoManufacturer'),
                part_model: `${offer.carBrand} ${offer.carModel} ${offer.yearFrom}–${offer.yearTo}`,
                manufacturer_number: null,
                oem_number: null,
                no_visible_number: true,
                dealer_slug: `demo-dealer-${offer.dealerIndex}`,
                dealer_name: v('demoDealerName', { n: offer.dealerIndex }),
                exact_number_match: false,
                trustLevel: 'none' as const,
                photo_count: '0',
                unreviewed_fitment_count: '0',
              })),
            };
          })(),
        )
      : searching
        ? searchPartOffers({
            q: q || undefined,
            type: type || undefined,
            carBrand: carBrand || undefined,
            carModel: carModel || undefined,
            year: year ? Number(year) : undefined,
            city: city || undefined,
            condition: condition || undefined,
            take: 24,
            skip: (offerPage - 1) * 24,
          }).catch(() => null)
        : Promise.resolve(null),
  ]);
  /* An out-of-range page with real results is not «no offers»: recover
     the last page like the catalogue/search pages do. */
  let offers = offersLoaded;
  let effectiveOfferPage = offerPage;
  if (!demo && offers && offers.items.length === 0 && offers.total > 0 && offerPage > 1) {
    effectiveOfferPage = Math.max(1, Math.ceil(offers.total / 24));
    offers = await searchPartOffers({
      q: q || undefined,
      type: type || undefined,
      carBrand: carBrand || undefined,
      carModel: carModel || undefined,
      year: year ? Number(year) : undefined,
      city: city || undefined,
      condition: condition || undefined,
      take: 24,
      skip: (effectiveOfferPage - 1) * 24,
    }).catch(() => offers);
  }
  const t = await getTranslations({ locale, namespace: 'parts' });
  const states = await getTranslations({ locale, namespace: 'states' });
  let loaded = await loadParts({
    brand: brand || undefined,
    category: category || undefined,
    take: PAGE_SIZE,
    skip: (page - 1) * PAGE_SIZE,
  });
  if (
    loaded.state !== 'unavailable' &&
    loaded.parts.items.length === 0 &&
    loaded.parts.total > 0 &&
    page > 1
  ) {
    const lastPage = Math.max(1, Math.ceil(loaded.parts.total / PAGE_SIZE));
    loaded = await loadParts({
      brand: brand || undefined,
      category: category || undefined,
      take: PAGE_SIZE,
      skip: (lastPage - 1) * PAGE_SIZE,
    });
  }

  /* Every link keeps both sections' state; a brand/category change resets
     the catalogue page, the pager keeps the filters it pages through. */
  const href = (patch: Parameters<typeof partsHref>[2] = {}) => partsHref(locale, filters, patch);

  /* A catalogue outage must not take the market search down with it: the
     offers/types above were fetched independently, so only the catalogue
     section below shows the unavailable state. */
  const parts =
    loaded.state === 'unavailable'
      ? { items: [], total: 0, take: PAGE_SIZE, skip: 0 }
      : loaded.parts;
  const brands = loaded.state === 'unavailable' ? [] : loaded.brands;
  const categories = loaded.state === 'unavailable' ? [] : loaded.categories;

  /* A generic description is translated; a trade designation is printed exactly as the
     maker wrote it. See lib/part-labels.ts. */
  const partName = (name: string) => {
    const key = genericNameKey(name);
    return key && t.has(key as never) ? t(key as never) : name;
  };
  const total = parts.total;
  const effectivePage = Math.floor(parts.skip / PAGE_SIZE) + 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : parts.skip + 1;
  const to = parts.skip + parts.items.length;

  return (
    <PageShell>
      <PageHero
        title={t('title')}
        lead={t('lead')}
        actions={
          <Link className="btn primary" href={`/${locale}/parts/sell`}>
            {market('sellCta')}
          </Link>
        }
      />

      {demo ? (
        <p className="vv-demo-banner" role="note">
          <strong>{v('demoBannerTitle')}</strong> — {v('demoBannerBody')}
        </p>
      ) : null}
      <section className="vv-parts-search" aria-label={market('searchTitle')}>
        <h2>{market('searchTitle')}</h2>
        <p className="vv-search-lead">{market('searchLead')}</p>
        {(partTypes ?? []).length ? (
          <ul className="vv-chips" aria-label={v('visualPartsChipsLabel')}>
            {(partTypes ?? []).slice(0, 10).map((x) => {
              const name = locale === 'ar' ? x.nameAr : x.nameEn;
              return (
                <li key={x.code}>
                  <Link
                    className="vv-chip"
                    href={href({ q: name, offerPage: 1 })}
                    aria-current={q === name ? 'page' : undefined}
                  >
                    {name}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : null}
        <form className="vv-parts-form" method="get" action={`/${locale}/parts`}>
          {/* The catalogue half of the state rides along, so searching offers
              does not silently clear the brand/category — or the catalogue
              page — below. Only the offer search's own page resets: it is
              not carried, so a new search starts at its first page. */}
          {brand ? <input type="hidden" name="brand" value={brand} /> : null}
          {category ? <input type="hidden" name="category" value={category} /> : null}
          {page > 1 ? <input type="hidden" name="page" value={page} /> : null}
          <label className="vv-field-full vv-capsule">
            {market('q')}
            {/* Design 11 instant suggestions: the market name is the only
                displayed choice («بوجيهات», «تيل فرامل»); synonyms
                («شمعة احتراق», «فحمات فرامل») and the other locale's name
                ride as keywords, so typing them matches without ever
                being shown as the part's name. */}
            <SearchAutocomplete
              id="vision-part-search"
              name="q"
              defaultValue={q}
              placeholder={market('qPlaceholder')}
              maxLength={64}
              dir="auto"
              suggestions={(partTypes ?? []).map((x) => {
                const name = locale === 'ar' ? x.nameAr : x.nameEn;
                return {
                  value: name,
                  label: name,
                  keywords: [...(x.synonyms ?? []), x.nameAr, x.nameEn].join(' '),
                  group: 'part' as const,
                  detail: ui('searchPart'),
                };
              })}
              makeLabel={ui('searchMake')}
              modelLabel={ui('searchModel')}
              recentLabel={ui('recentSearches')}
              clearLabel={ui('clearRecentSearches')}
              clearInputLabel={ui('clearSearchInput')}
              removeRecentLabel={ui('removeRecentSearch')}
              keyboardHintsLabel={ui('searchKeyboardHints')}
              noSuggestionsLabel={ui('searchNoSuggestions')}
              viewAllLabel={ui('searchViewAll')}
              viewAllHref={`/${locale}/parts`}
              makeDetailTemplate={ui('searchMakeModels')}
              partLabel={ui('searchPart')}
            />
          </label>
          <label>
            {market('type')}
            <select name="type" defaultValue={type}>
              <option value="">{market('allTypes')}</option>
              {/* A type the URL asked for stays visible even when the list no
                  longer carries it, so the control matches the results. */}
              {type && !(partTypes ?? []).some((x) => x.code === type) ? (
                <option value={type}>{type}</option>
              ) : null}
              {(partTypes ?? []).map((x) => (
                <option key={x.code} value={x.code}>
                  {locale === 'ar' ? x.nameAr : x.nameEn}
                </option>
              ))}
            </select>
          </label>
          <label>
            {market('carBrand')}
            <input name="carBrand" defaultValue={carBrand} />
          </label>
          <label>
            {market('carModel')}
            <input name="carModel" defaultValue={carModel} />
          </label>
          {carBrand || carModel || year ? (
            <p className="vv-field-full" role="note">
              {market('carFilterTrustNote')}
            </p>
          ) : null}
          <label>
            {market('year')}
            <input name="year" type="number" min={1950} max={2100} step={1} defaultValue={year} />
          </label>
          <label>
            {market('city')}
            <input name="city" defaultValue={city} />
          </label>
          <label>
            {market('condition')}
            <select name="condition" defaultValue={condition}>
              <option value="">{market('allConditions')}</option>
              <option value="new">{market('new')}</option>
              <option value="used">{market('used')}</option>
            </select>
          </label>
          <div className="vv-parts-actions vv-field-full">
            <button className="btn primary" type="submit">
              {market('search')}
            </button>
            {searching ? (
              <Link
                className="btn ghost"
                href={href({
                  q: '',
                  type: '',
                  carBrand: '',
                  carModel: '',
                  year: '',
                  city: '',
                  condition: '',
                })}
              >
                {market('clearOfferSearch')}
              </Link>
            ) : null}
          </div>
        </form>
        {partTypes === null ? <p role="status">{market('typesUnavailable')}</p> : null}
        {searching ? (
          offers === null ? (
            /* A failed search is not an empty market: saying "no offers
               match" when the API never answered invents a result. */
            <StateBlock
              kind="unavailable"
              title={states('unavailableTitle')}
              body={states('unavailableBody')}
              hint={states('unavailableHint')}
              actions={
                <Link className="btn primary" href={href()}>
                  {states('retry')}
                </Link>
              }
            />
          ) : offers.items.length ? (
            <>
              <div className="vv-results-head">
                <h2>{v('visualPartsResults')}</h2>
                <p>
                  {demo
                    ? v('demoOffersFound', { count: offers.total })
                    : market('offersFound', { count: offers.total })}
                </p>
              </div>
              <ul className="vv-card-grid">
                {offers.items.map((offer) => (
                  <li key={offer.id}>
                    <article className="vv-offer-card">
                      <span className="vv-card-media" aria-hidden="true">
                        <svg
                          width="26"
                          height="26"
                          className="vv-ico vv-ico-lg"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <circle cx="12" cy="12" r="3.2" />
                          <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" />
                        </svg>
                      </span>
                      {demo ? <span className="vv-demo-badge">{v('demoBadge')}</span> : null}
                      <h3>
                        <Link href={`/${locale}/parts/offers/${offer.id}`}>
                          {offer.market_name}
                        </Link>
                      </h3>
                      <p>
                        {[
                          offer.manufacturer,
                          offer.part_model,
                          offer.condition === 'used'
                            ? market('used')
                            : offer.condition === 'new'
                              ? market('new')
                              : null,
                          `${market('quantity')}: ${offer.quantity}`,
                          offer.delivery_available ? market('delivery') : null,
                          offer.pickup_available ? market('pickup') : null,
                          offer.warranty
                            ? `${market('warranty')} (${market('trustDealerClaim')}): ${offer.warranty}`
                            : null,
                          offer.manufacturer_number ??
                            offer.oem_number ??
                            (offer.no_visible_number ? market('noVisibleNumber') : null),
                          offer.city,
                        ]
                          .filter(Boolean)
                          .join(' · ')}{' '}
                        ·{' '}
                        {Number(offer.photo_count ?? 0) > 0
                          ? `${market('photoCount', { count: Number(offer.photo_count) })} · `
                          : ''}
                        {expirySegment(offer.expires_at, locale, (date) =>
                          market('expiresOn', { date }),
                        )}
                        {offer.price_amount ? (
                          <>
                            <strong>
                              {formatPriceAmount(offer.price_amount, locale)}{' '}
                              {offer.currency_code === 'EGP'
                                ? market('currencyEgp')
                                : offer.currency_code}
                            </strong>{' '}
                            ·{' '}
                          </>
                        ) : null}
                        {market('completeness', { score: offer.completeness })} ·{' '}
                        {demo
                          ? v('demoBadge')
                          : offer.trustLevel === 'oem'
                            ? market('trustOem')
                            : offer.trustLevel === 'reviewed'
                              ? market('trustReviewed')
                              : offer.trustLevel === 'dealer_claim'
                                ? market('trustDealerClaim')
                                : market('noReviewedFitments')}
                        {Number(offer.unreviewed_fitment_count ?? 0) > 0
                          ? ` · ${market('unreviewedFitmentsShort')}`
                          : ''}
                        {offer.exact_number_match ? ` · ${market('exactNumber')}` : ''} ·{' '}
                        {offer.dealer_slug ? (
                          <Link href={`/${locale}/parts/dealers/${offer.dealer_slug}`}>
                            {offer.dealer_name}
                          </Link>
                        ) : (
                          offer.dealer_name
                        )}
                      </p>
                      <div className="vv-card-foot">
                        <Link className="btn primary" href={`/${locale}/parts/offers/${offer.id}`}>
                          {v('visualViewOffer')}
                        </Link>
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
              {offers.total > 24 ? (
                <Pager
                  page={effectiveOfferPage}
                  pages={Math.ceil(offers.total / 24)}
                  hrefFor={(next) => href({ offerPage: next })}
                  t={t}
                />
              ) : null}
            </>
          ) : (
            <StateBlock
              kind="search"
              title={market(carBrand || carModel || year ? 'noOffersCarFilter' : 'noOffers')}
              actions={
                <Link
                  className="btn ghost"
                  href={href({
                    q: '',
                    type: '',
                    carBrand: '',
                    carModel: '',
                    year: '',
                    city: '',
                    condition: '',
                  })}
                >
                  {market('clearOfferSearch')}
                </Link>
              }
            />
          )
        ) : null}
      </section>

      <div className="vv-results-head">
        <h2>{market('catalogueTitle')}</h2>
      </div>
      {loaded.state === 'unavailable' ? (
        <StateBlock
          kind="unavailable"
          title={loaded.timedOut ? states('timeoutTitle') : states('unavailableTitle')}
          body={loaded.timedOut ? states('timeoutBody') : states('unavailableBody')}
          hint={states('unavailableHint')}
          actions={
            <Link className="btn primary" href={href()}>
              {states('retry')}
            </Link>
          }
        />
      ) : (
        <>
          <nav className="vv-filter-card" aria-label={t('filters')}>
            <div>
              <h3>{t('brand')}</h3>
              <ul className="vv-chips">
                <li>
                  <Link
                    className="vv-chip"
                    href={href({ brand: '' })}
                    aria-current={brand ? undefined : 'page'}
                  >
                    {t('allBrands')}
                  </Link>
                </li>
                {brands.map((option) => (
                  <li key={option.slug}>
                    <Link
                      href={href({ brand: option.slug })}
                      aria-current={brand === option.slug ? 'page' : undefined}
                    >
                      {option.name} ({option.parts})
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3>{t('category')}</h3>
              <ul className="vv-chips">
                <li>
                  <Link
                    className="vv-chip"
                    href={href({ category: '' })}
                    aria-current={category ? undefined : 'page'}
                  >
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
                          className="vv-chip"
                          href={href({ category: addressable })}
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
            </div>
          </nav>

          {parts.items.length === 0 ? (
            <StateBlock
              kind="empty"
              title={t('emptyTitle')}
              body={brand || category ? t('emptyFiltered') : t('emptyCatalogue')}
              actions={
                brand || category ? (
                  <Link className="btn ghost" href={href({ brand: '', category: '' })}>
                    {t('allBrands')} · {t('allCategories')}
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <>
              <p>
                {t('showing', {
                  from: from.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US'),
                  to: to.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US'),
                  total: total.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US'),
                })}
              </p>
              {pages > 1 ? (
                <Pager
                  page={effectivePage}
                  pages={pages}
                  hrefFor={(next) => href({ page: next })}
                  t={t}
                />
              ) : null}
              <ul className="vv-card-grid">
                {parts.items.map((part) => {
                  const catKey = categoryNameKey(part.categoryCode);
                  return (
                    <li key={part.id}>
                      <article className="vv-part-card">
                        <span className="vv-card-media" aria-hidden="true">
                          <svg
                            width="26"
                            height="26"
                            className="vv-ico vv-ico-lg"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            aria-hidden="true"
                            focusable="false"
                          >
                            <circle cx="12" cy="12" r="3.2" />
                            <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" />
                          </svg>
                        </span>
                        <h3>
                          <Link href={`/${locale}/parts/${part.slug}`}>{partName(part.name)}</Link>
                        </h3>
                        <p>
                          {part.brandName} ·{' '}
                          {catKey && t.has(catKey as never)
                            ? t(catKey as never)
                            : part.categoryName}{' '}
                          · {part.sku}
                        </p>
                        {part.verificationStatus !== 'verified' ? (
                          <PartStatusBadge label={t('notVerified')} />
                        ) : null}
                        <div className="vv-card-foot">
                          <Link className="btn ghost" href={`/${locale}/parts/${part.slug}`}>
                            {v('visualViewOffer')}
                          </Link>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>
              {pages > 1 ? (
                <Pager
                  page={effectivePage}
                  pages={pages}
                  hrefFor={(next) => href({ page: next })}
                  t={t}
                />
              ) : null}
            </>
          )}
        </>
      )}
    </PageShell>
  );
}
