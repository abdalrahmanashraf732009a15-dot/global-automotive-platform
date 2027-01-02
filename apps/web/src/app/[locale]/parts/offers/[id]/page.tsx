import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { OfferReportButton } from '@/components/OfferReportButton';
import { ShareButton } from '@/components/ShareButton';
import { CopyTextButton } from '@/components/CopyTextButton';
import { StateBlock } from '@/components/StateBlock';
import { getPartOffer, listPartTypes } from '@/lib/api';
import { photoDisplayUrl } from '@/lib/photo-url';
import { formatPriceAmount } from '@/lib/money';
import { telHref, whatsappHref } from '@/lib/phone';
import { formatValidDate, validDate } from '@/lib/offer-date';
import { demoOfferById, demoPreviewEnabled } from '@/lib/demo-preview';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  try {
    const detail = await getPartOffer(id);
    if (!detail) return {};
    const o = detail.offer;
    return {
      title: String(o.market_name ?? ''),
      description: `${o.manufacturer ?? ''} · ${o.manufacturer_number ?? o.oem_number ?? ''} · ${o.city ?? ''}`,
    };
  } catch {
    return {};
  }
}

/** One dealer offer: exact identity, fitments with explicit trust, photos,
 *  sale data, dealer contact (no in-site payment), and other dealers' offers
 *  for the same part definition. */
export default async function PartOfferPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'partsMarket' });
  const states = await getTranslations({ locale, namespace: 'states' });
  const nav = await getTranslations({ locale, namespace: 'nav' });
  const ui = await getTranslations({ locale, namespace: 'ui' });
  const demoOffer = demoPreviewEnabled() ? demoOfferById(id) : null;
  if (demoOffer) {
    const v = await getTranslations({ locale, namespace: 'vision' });
    const typeName = v(`demoPartTypes.${demoOffer.typeCode}` as never);
    return (
      <PageShell>
        <p className="vv-demo-banner" role="note">
          <strong>{v('demoBannerTitle')}</strong> — {v('demoBannerBody')}
        </p>
        <span className="vv-demo-badge">{v('demoBadge')}</span>
        <h1>{v('demoOfferName', { type: typeName, n: demoOffer.variant })}</h1>
        <p>
          {v('demoManufacturer')} · {demoOffer.carBrand} {demoOffer.carModel} {demoOffer.yearFrom}–
          {demoOffer.yearTo} · {v(demoOffer.cityKey as never)} · {t('quantity')}:{' '}
          {demoOffer.quantity} · {demoOffer.condition === 'used' ? t('used') : t('new')}
        </p>
        <p>
          <Link href={`/${locale}/parts/dealers/demo-dealer-${demoOffer.dealerIndex}`}>
            {v('demoDealerName', { n: demoOffer.dealerIndex })}
          </Link>{' '}
          · <Link href={`/${locale}/parts?type=${demoOffer.typeCode}`}>{typeName}</Link>
        </p>
      </PageShell>
    );
  }
  let detail;
  try {
    detail = await getPartOffer(id);
  } catch {
    return (
      <PageShell>
        <StateBlock
          headingLevel={1}
          kind="unavailable"
          title={states('unavailableTitle')}
          body={states('unavailableBody')}
          actions={
            <Link className="btn primary" href={`/${locale}/parts/offers/${id}`}>
              {states('retry')}
            </Link>
          }
        />
      </PageShell>
    );
  }
  if (!detail) notFound();
  const o = detail.offer;
  const s = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
  /* Dealer-typed contact text becomes a link only when its shape is a
     diallable number: an unshaped phone stays plain text, an unshaped
     WhatsApp value draws no line at all (see lib/phone). */
  const contactPhone = s(o.contact_phone) ?? s(o.dealer_phone);
  const contactPhoneHref = telHref(contactPhone);
  const contactWhatsapp = s(o.contact_whatsapp) ?? s(o.dealer_whatsapp);
  const contactWhatsappHref = whatsappHref(
    contactWhatsapp,
    `${s(o.market_name) ?? ''} ${s(o.manufacturer) ?? ''} ${s(o.manufacturer_number) ?? s(o.oem_number) ?? ''}`.trim(),
  );
  const trustLabel = (level: unknown) =>
    level === 'oem'
      ? t('trustOem')
      : level === 'reviewed'
        ? t('trustReviewed')
        : level === 'dealer_claim'
          ? t('trustDealerClaim')
          : t('noReviewedFitments');
  const guided = (o.guided_fields ?? {}) as Record<string, string>;
  const guidedLabels = new Map<string, string>();
  let partTypeName: string | null = null;
  try {
    const type = (await listPartTypes()).find((x) => x.code === o.part_type_code);
    partTypeName = type ? (locale === 'ar' ? type.nameAr : type.nameEn) : null;
    for (const field of type?.guidedFields ?? [])
      guidedLabels.set(field.key, locale === 'ar' ? field.labelAr : field.labelEn);
  } catch {
    /* Labels are presentation only; raw keys remain readable if types fail. */
  }

  return (
    <PageShell>
      <article className="market-offer">
        <nav className="crumbs" aria-label={t('breadcrumb')}>
          <Link href={`/${locale}`}>{nav('home')}</Link>{' '}
          {<span aria-hidden="true">{locale === 'ar' ? '‹' : '›'}</span>}{' '}
          <Link href={`/${locale}/parts`}>{t('searchTitle')}</Link>
          {partTypeName ? (
            <>
              {' '}
              <span aria-hidden="true">{locale === 'ar' ? '‹' : '›'}</span>{' '}
              <Link href={`/${locale}/parts?q=${encodeURIComponent(partTypeName)}`}>
                {partTypeName}
              </Link>
            </>
          ) : null}{' '}
          {<span aria-hidden="true">{locale === 'ar' ? '‹' : '›'}</span>}{' '}
          <span aria-current="page">{s(o.market_name)}</span>
        </nav>
        <h1>{s(o.market_name)}</h1>
        <ShareButton
          title={s(o.market_name) ?? ''}
          labels={{ share: ui('share'), shareCopied: ui('shareCopied') }}
        />
        <p>
          {[
            s(o.manufacturer),
            s(o.part_model),
            o.condition === 'used' ? t('used') : o.condition === 'new' ? t('new') : null,
          ]
            .filter(Boolean)
            .join(' · ')}{' '}
          · {t('completeness', { score: Number(o.completeness ?? 0) })}
        </p>
        <p>
          <strong>
            {formatPriceAmount(o.price_amount, locale)}{' '}
            {s(o.currency_code) === 'EGP' ? t('currencyEgp') : s(o.currency_code)}
          </strong>{' '}
          · {s(o.city)}
          {o.pickup_available ? ` · ${t('pickup')}` : ''}
          {o.delivery_available ? ` · ${t('delivery')}` : ''}
          {s(o.quantity) ? ` · ${t('quantity')}: ${s(o.quantity)}` : ''}
          {s(o.warranty) ? ` · ${t('warranty')} (${t('trustDealerClaim')}): ${s(o.warranty)}` : ''}
          {s(o.delivery_note)
            ? ` · ${t('deliveryNote')} (${t('trustDealerClaim')}): ${s(o.delivery_note)}`
            : ''}
        </p>
        {validDate(o.expires_at) ? (
          <p>
            {t('expires', { date: formatValidDate(o.expires_at, locale) ?? '' })}
            {' · '}
            {t('daysLeft', {
              days: Math.max(
                0,
                Math.ceil(((validDate(o.expires_at)?.getTime() ?? 0) - Date.now()) / 86400000),
              ),
            })}
          </p>
        ) : null}
        {formatValidDate(o.last_confirmed_at, locale) ? (
          <p>{t('lastConfirmed', { date: formatValidDate(o.last_confirmed_at, locale) ?? '' })}</p>
        ) : null}

        {detail.photos.length ? (
          <section className="market-card" aria-label={t('photos')}>
            <h2>{t('photos')}</h2>
            <ul className="market-photos">
              {[...detail.photos]
                .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
                .map((photo, i) => (
                  <li key={i} id={`offer-photo-${i}`}>
                    <span dir="ltr">
                      {i + 1}/{detail.photos.length}
                    </span>
                    {/* Dealer-supplied photo URL; plain img because the host is
                        the dealer's. Wrapped in a link so the label/defect
                        photo can be opened full-size. */}
                    <a href={photoDisplayUrl(photo.url)} target="_blank" rel="noreferrer">
                      <img
                        src={photoDisplayUrl(photo.url)}
                        alt={
                          photo.kind === 'full'
                            ? t('photoFull')
                            : photo.kind === 'label'
                              ? t('photoLabel')
                              : photo.kind === 'mounting'
                                ? t('photoMounting')
                                : photo.kind === 'defect'
                                  ? t('photoDefect')
                                  : t('photoOther')
                        }
                        loading="lazy"
                      />
                    </a>
                  </li>
                ))}
            </ul>
            <ul className="market-photo-thumbs">
              {[...detail.photos]
                .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
                .map((photo, i) => (
                  <li key={i}>
                    <a href={`#offer-photo-${i}`} aria-label={`${i + 1}/${detail.photos.length}`}>
                      <img src={photoDisplayUrl(photo.url)} alt="" loading="lazy" />
                    </a>
                  </li>
                ))}
            </ul>
          </section>
        ) : (
          <section className="market-card" aria-label={t('photos')}>
            <h2>{t('photos')}</h2>
            <p>{t('noPhotos')}</p>
          </section>
        )}

        <dl className="market-facts">
          {s(o.manufacturer_number) ? (
            <div>
              <dt>{t('manufacturerNumber')}</dt>
              <dd dir="ltr">
                {s(o.manufacturer_number)}{' '}
                <CopyTextButton
                  text={s(o.manufacturer_number) ?? ''}
                  label={t('copyNumber')}
                  copiedLabel={t('copied')}
                />
              </dd>
            </div>
          ) : null}
          {s(o.oem_number) ? (
            <div>
              <dt>{t('oemNumber')}</dt>
              <dd dir="ltr">
                {s(o.oem_number)}{' '}
                <CopyTextButton
                  text={s(o.oem_number) ?? ''}
                  label={t('copyNumber')}
                  copiedLabel={t('copied')}
                />
              </dd>
            </div>
          ) : null}
          {Array.isArray(o.alternate_numbers) && o.alternate_numbers.length ? (
            <div>
              <dt>{t('alternateNumbers')}</dt>
              <dd dir="ltr">
                {(o.alternate_numbers as string[]).map((number, i) => (
                  <span key={`${number}-${i}`}>
                    {i > 0 ? ', ' : ''}
                    {number}{' '}
                    <CopyTextButton
                      text={number}
                      label={t('copyNumber')}
                      copiedLabel={t('copied')}
                    />
                  </span>
                ))}
              </dd>
            </div>
          ) : null}
          {o.no_visible_number ? (
            <div>
              <dt>{t('manufacturerNumber')}</dt>
              <dd>{t('noVisibleNumber')}</dd>
            </div>
          ) : null}
          {s(o.country_of_origin) ? (
            <div>
              <dt>
                {t('countryOfOrigin')} ({t('trustDealerClaim')})
              </dt>
              <dd>{s(o.country_of_origin)}</dd>
            </div>
          ) : null}
          {s(o.manufacture_year) ? (
            <div>
              <dt>
                {t('manufactureYear')} ({t('trustDealerClaim')})
              </dt>
              <dd>{s(o.manufacture_year)}</dd>
            </div>
          ) : null}
          {Object.entries(guided)
            .filter(([, value]) => String(value ?? '').trim())
            .map(([key, value]) => (
              <div key={key}>
                <dt>
                  {guidedLabels.get(key) ?? key} ({t('trustDealerClaim')})
                </dt>
                <dd>
                  <bdi>{value}</bdi>
                </dd>
              </div>
            ))}
        </dl>
        {s(o.description) ? (
          <p>
            {t('description')} ({t('trustDealerClaim')}): <bdi>{s(o.description)}</bdi>
          </p>
        ) : null}
        {s(o.notes) ? (
          <p>
            {t('notes')} ({t('trustDealerClaim')}): <bdi>{s(o.notes)}</bdi>
          </p>
        ) : null}
        {s(o.other_fitments) ? (
          /* Free-text fitment is a dealer claim like any unreviewed
             structured fitment: labelled as such, never presented as
             confirmed compatibility. */
          <p>
            {t('otherFitments')} ({t('trustDealerClaim')}): <bdi>{s(o.other_fitments)}</bdi>
          </p>
        ) : null}

        <section className="market-card">
          <h2>{t('fitments')}</h2>
          {(detail.unreviewedFitmentCount ?? 0) > 0 || s(o.other_fitments) ? (
            <p>{t('unreviewedFitmentsNote')}</p>
          ) : null}
          {detail.fitments.length === 0 ? <p>{t('noReviewedFitments')}</p> : null}
          <ul className="market-fitments">
            {detail.fitments.slice(0, 4).map((fit, i) => (
              <li key={i}>
                {fit.is_exclusion ? `${t('exclusion')}: ` : ''}
                {s(fit.car_brand)} {s(fit.car_model)}
                {s(fit.year_from) || s(fit.year_to)
                  ? ` ${s(fit.year_from) ?? ''}–${s(fit.year_to) ?? ''}`
                  : ''}
                {s(fit.generation) ? ` · ${s(fit.generation)}` : ''}
                {s(fit.engine) ? ` · ${s(fit.engine)}` : ''}
                {s(fit.trim) ? ` · ${s(fit.trim)}` : ''}
                {s(fit.mounting_position) ? ` · ${s(fit.mounting_position)}` : ''} —{' '}
                {trustLabel(fit.trust_level)}
              </li>
            ))}
          </ul>
          {detail.fitments.length > 4 ? (
            <details>
              <summary>{t('showAllFitments', { count: detail.fitments.length })}</summary>
              <ul className="market-fitments">
                {detail.fitments.slice(4).map((fit, i) => (
                  <li key={i + 4}>
                    {fit.is_exclusion ? `${t('exclusion')}: ` : ''}
                    {s(fit.car_brand)} {s(fit.car_model)}
                    {s(fit.year_from) || s(fit.year_to)
                      ? ` ${s(fit.year_from) ?? ''}–${s(fit.year_to) ?? ''}`
                      : ''}
                    {s(fit.generation) ? ` · ${s(fit.generation)}` : ''}
                    {s(fit.engine) ? ` · ${s(fit.engine)}` : ''}
                    {s(fit.trim) ? ` · ${s(fit.trim)}` : ''}
                    {s(fit.mounting_position) ? ` · ${s(fit.mounting_position)}` : ''} —{' '}
                    {trustLabel(fit.trust_level)}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>

        <section className="market-card">
          <h2>{t('contactDealer')}</h2>
          <p>
            {s(o.dealer_slug) ? (
              <Link href={`/${locale}/parts/dealers/${s(o.dealer_slug)}`}>{s(o.dealer_name)}</Link>
            ) : (
              s(o.dealer_name)
            )}
            {s(o.dealer_city) ? ` · ${s(o.dealer_city)}` : ''}
          </p>
          {contactPhone ? (
            <p>
              {contactPhoneHref ? (
                <a dir="ltr" href={contactPhoneHref}>
                  {contactPhone}
                </a>
              ) : (
                <span dir="ltr">{contactPhone}</span>
              )}
            </p>
          ) : null}
          {contactWhatsappHref ? (
            <p>
              <a href={contactWhatsappHref}>
                {t('dealerWhatsapp')}: <span dir="ltr">{contactWhatsapp}</span>
              </a>
            </p>
          ) : null}
        </section>

        {/* This page only renders for a published, unexpired offer, so a
            buyer can always report it; the API refuses own/duplicate
            reports and the form explains each refusal. */}
        <OfferReportButton
          offerId={id}
          locale={locale}
          labels={{
            actionBusy: t('actionBusy'),
            button: t('report.button'),
            title: t('report.title'),
            lead: t('report.lead'),
            category: t('report.category'),
            categoryPlaceholder: t('report.categoryPlaceholder'),
            categories: {
              scam: t('report.categories.scam'),
              wrong_part: t('report.categories.wrong_part'),
              wrong_price: t('report.categories.wrong_price'),
              unavailable: t('report.categories.unavailable'),
              abusive: t('report.categories.abusive'),
              other: t('report.categories.other'),
            },
            reason: t('report.reason'),
            reasonPlaceholder: t('report.reasonPlaceholder'),
            reasonHint: t('report.reasonHint'),
            submit: t('report.submit'),
            cancel: t('report.cancel'),
            sent: t('report.sent'),
            loginCta: t('report.loginCta'),
            errors: {
              login: t('report.errors.login'),
              ownOffer: t('report.errors.ownOffer'),
              alreadyReported: t('report.errors.alreadyReported'),
              offerGone: t('report.errors.offerGone'),
              generic: t('report.errors.generic'),
            },
          }}
        />

        {detail.otherOffersForSamePart.length ? (
          <section className="market-card">
            <h2>{t('samePartOffers')}</h2>
            <ul className="market-offer-list">
              {detail.otherOffersForSamePart.map((other, i) => (
                <li key={i} className="market-offer-card">
                  {s(other.photo_url) ? (
                    <img
                      src={photoDisplayUrl(String(other.photo_url))}
                      alt={s(o.market_name) ?? ''}
                      loading="lazy"
                    />
                  ) : null}
                  <Link href={`/${locale}/parts/offers/${s(other.id)}`}>
                    {s(other.dealer_name)} · {s(other.city)} ·{' '}
                    {s(other.condition) === 'used'
                      ? t('used')
                      : s(other.condition) === 'new'
                        ? t('new')
                        : ''}{' '}
                    · {formatPriceAmount(other.price_amount, locale)}{' '}
                    {s(other.currency_code) === 'EGP' ? t('currencyEgp') : s(other.currency_code)} ·{' '}
                    {formatValidDate(other.expires_at, locale)
                      ? `${t('expires', {
                          date: formatValidDate(other.expires_at, locale) ?? '',
                        })} · `
                      : ''}
                    {t('completeness', { score: Number(other.completeness ?? 0) })} ·{' '}
                    {trustLabel(other.trustLevel)}
                    {Number(other.unreviewed_fitment_count ?? 0) > 0
                      ? ` · ${t('unreviewedFitmentsShort')} (${Number(other.unreviewed_fitment_count)})`
                      : ''}
                  </Link>
                  {s(other.dealer_slug) ? (
                    <>
                      {' · '}
                      <Link href={`/${locale}/parts/dealers/${s(other.dealer_slug)}`}>
                        {s(other.dealer_name)}
                      </Link>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </article>
    </PageShell>
  );
}
