import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { ShareButton } from '@/components/ShareButton';
import { StateBlock } from '@/components/StateBlock';
import { getPartDealer } from '@/lib/api';
import { photoDisplayUrl } from '@/lib/photo-url';
import { formatPriceAmount } from '@/lib/money';
import { telHref, whatsappHref } from '@/lib/phone';
import { formatValidDate, validDate } from '@/lib/offer-date';
import { demoDealerOffers, demoPreviewEnabled } from '@/lib/demo-preview';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  try {
    const page = await getPartDealer(slug);
    if (!page) return {};
    const t = await getTranslations({ locale, namespace: 'partsMarket' });
    const description = String(page.dealer.description ?? '').trim();
    return {
      title: String(page.dealer.display_name ?? ''),
      /* Dealer-written text never travels unlabelled, metadata included. */
      description: description ? `${t('trustDealerClaim')}: ${description}` : undefined,
    };
  } catch {
    return {};
  }
}

/** Public page of an approved parts dealer, with only their live offers. */
export default async function PartDealerPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'partsMarket' });
  const nav = await getTranslations({ locale, namespace: 'nav' });
  const states = await getTranslations({ locale, namespace: 'states' });
  const ui = await getTranslations({ locale, namespace: 'ui' });
  const demoMatch = demoPreviewEnabled() ? /^demo-dealer-([1-6])$/.exec(slug) : null;
  if (demoMatch) {
    const v = await getTranslations({ locale, namespace: 'vision' });
    const dealerIndex = Number(demoMatch[1]);
    const offers = demoDealerOffers(dealerIndex);
    return (
      <PageShell>
        <p className="vv-demo-banner" role="note">
          <strong>{v('demoBannerTitle')}</strong> — {v('demoBannerBody')}
        </p>
        <span className="vv-demo-badge">{v('demoBadge')}</span>
        <h1>{v('demoDealerName', { n: dealerIndex })}</h1>
        <p>{t('offersFound', { count: offers.length })}</p>
        <ul className="vv-card-grid">
          {offers.map((offer) => (
            <li key={offer.id}>
              <article className="vv-offer-card">
                <span className="vv-demo-badge">{v('demoBadge')}</span>
                <h3>
                  <Link href={`/${locale}/parts/offers/${offer.id}`}>
                    {v('demoOfferName', {
                      type: v(`demoPartTypes.${offer.typeCode}` as never),
                      n: offer.variant,
                    })}
                  </Link>
                </h3>
                <p>
                  {offer.carBrand} {offer.carModel} {offer.yearFrom}–{offer.yearTo} ·{' '}
                  {v(offer.cityKey as never)}
                </p>
              </article>
            </li>
          ))}
        </ul>
      </PageShell>
    );
  }
  let page;
  try {
    page = await getPartDealer(slug);
  } catch {
    return (
      <PageShell>
        <StateBlock
          headingLevel={1}
          kind="unavailable"
          title={states('unavailableTitle')}
          body={states('unavailableBody')}
          actions={
            <Link className="btn primary" href={`/${locale}/parts/dealers/${slug}`}>
              {states('retry')}
            </Link>
          }
        />
      </PageShell>
    );
  }
  if (!page) notFound();
  const d = page.dealer;
  const s = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
  const trustLabel = (level: unknown) =>
    level === 'oem'
      ? t('trustOem')
      : level === 'reviewed'
        ? t('trustReviewed')
        : level === 'dealer_claim'
          ? t('trustDealerClaim')
          : t('noReviewedFitments');

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('breadcrumb')}>
        <Link href={`/${locale}`}>{nav('home')}</Link>{' '}
        {<span aria-hidden="true">{locale === 'ar' ? '‹' : '›'}</span>}{' '}
        <Link href={`/${locale}/parts`}>{t('searchTitle')}</Link>{' '}
        {<span aria-hidden="true">{locale === 'ar' ? '‹' : '›'}</span>}{' '}
        <span aria-current="page" dir="auto">
          {s(d.display_name)}
        </span>
      </nav>
      <section className="market-card market-dealer-head vv-hero">
        <h1 dir="auto">{s(d.display_name)}</h1>
        <p>
          {s(d.city)}
          {s(d.address) ? (
            <>
              {s(d.city) ? ' · ' : ''}
              {s(d.address)} ({t('trustDealerClaim')})
            </>
          ) : null}
          {s(d.phone) ? (
            <>
              {' · '}
              {t('contactPhone')}:{' '}
              {telHref(s(d.phone)) ? (
                <a dir="ltr" href={telHref(s(d.phone)) as string}>
                  {s(d.phone)}
                </a>
              ) : (
                <span dir="ltr">{s(d.phone)}</span>
              )}
            </>
          ) : null}
          {whatsappHref(s(d.whatsapp)) ? (
            <>
              {' · '}
              {t('contactWhatsapp')}:{' '}
              <a dir="ltr" href={whatsappHref(s(d.whatsapp)) as string}>
                {s(d.whatsapp)}
              </a>
            </>
          ) : null}
        </p>
        {validDate(d.created_at) ? (
          <p>{t('memberSince', { year: String(validDate(d.created_at)?.getFullYear()) })}</p>
        ) : null}
        {s(d.description) ? (
          <p>
            {t('dealerDescription')} ({t('trustDealerClaim')}): <bdi>{s(d.description)}</bdi>
          </p>
        ) : null}
        <ShareButton
          title={s(d.display_name) ?? ''}
          labels={{ share: ui('share'), shareCopied: ui('shareCopied') }}
        />
      </section>

      <h2>
        {t('dealerOffers')} ({page.offerCount})
      </h2>
      {page.offers.length === 0 ? (
        <StateBlock kind="empty" title={t('noDealerOffers')} />
      ) : (
        <ul className="market-offer-list">
          {page.offers.map((offer, i) => (
            <li className="market-offer-card" key={i}>
              {s(offer.photo_url) ? (
                <img
                  src={photoDisplayUrl(String(offer.photo_url))}
                  alt={s(offer.market_name) ?? ''}
                  loading="lazy"
                />
              ) : null}
              <Link href={`/${locale}/parts/offers/${s(offer.id)}`}>{s(offer.market_name)}</Link>
              <p>
                {[
                  s(offer.manufacturer),
                  s(offer.part_model),
                  s(offer.manufacturer_number) ?? s(offer.oem_number),
                  s(offer.city),
                ]
                  .filter(Boolean)
                  .join(' · ')}{' '}
                ·{' '}
                <strong>
                  {formatPriceAmount(offer.price_amount, locale)}{' '}
                  {s(offer.currency_code) === 'EGP' ? t('currencyEgp') : s(offer.currency_code)}
                </strong>{' '}
                {s(offer.condition) === 'used'
                  ? ` · ${t('used')}`
                  : s(offer.condition) === 'new'
                    ? ` · ${t('new')}`
                    : ''}{' '}
                ·{' '}
                {formatValidDate(offer.expires_at, locale)
                  ? `${t('expires', {
                      date: formatValidDate(offer.expires_at, locale) ?? '',
                    })} · `
                  : ''}
                {t('completeness', { score: Number(offer.completeness ?? 0) })} ·{' '}
                {trustLabel(offer.trustLevel)}
                {Number(offer.unreviewed_fitment_count ?? 0) > 0
                  ? ` · ${t('unreviewedFitmentsShort')} (${Number(offer.unreviewed_fitment_count)})`
                  : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}
