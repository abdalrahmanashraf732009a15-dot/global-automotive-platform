import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { CopyTextButton } from '@/components/CopyTextButton';
import { ShareButton } from '@/components/ShareButton';
import { FEATURES } from '@/lib/features';
import { WORKSHOPS, phoneHref, placeLabel, relatedWorkshops, workshopById } from '@/lib/workshops';

/**
 * Workshop detail (approved design 06).
 *
 * Every line comes from the collected official-locator row: services, hours,
 * phone, address and the source it was read from. The collection carries no
 * rating, review, photograph or booking slot, so the page draws none of them;
 * a field the source does not state says so instead of showing a placeholder
 * value. A maps link appears only when the row carries coordinates.
 */

export const dynamic = 'force-dynamic';

export function generateStaticParams() {
  return ['ar', 'en'].flatMap((locale) => WORKSHOPS.map((w) => ({ locale, id: w.id })));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  if (!FEATURES.WORKSHOPS) notFound();
  const workshop = workshopById(id);
  const t = await getTranslations({ locale, namespace: 'pages.workshops' });
  return {
    title: workshop ? workshop.name : t('detailTitle'),
    description: t('lead'),
    robots: { index: false, follow: true },
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!FEATURES.WORKSHOPS) notFound();
  setRequestLocale(locale);
  const workshop = workshopById(id);
  if (!workshop) notFound();
  const t = await getTranslations('pages.workshops');
  const countryNames = await getTranslations('country');
  const ui = await getTranslations({ locale, namespace: 'ui' });
  const country = workshop.countryCode
    ? countryNames.has(workshop.countryCode)
      ? countryNames(workshop.countryCode)
      : workshop.countryCode
    : '';
  const address = [
    workshop.street,
    workshop.district,
    placeLabel(workshop.city, locale),
    workshop.postalCode,
    country,
  ]
    .filter(Boolean)
    .join(', ');
  const related = relatedWorkshops(workshop);
  const mapsHref =
    workshop.lat !== null && workshop.lng !== null
      ? `https://www.google.com/maps/dir/?api=1&destination=${workshop.lat},${workshop.lng}`
      : null;

  const rows: { label: string; value: React.ReactNode }[] = [
    { label: t('brand'), value: workshop.brand || t('notStated') },
    { label: t('operator'), value: workshop.operator ?? t('notStated') },
    { label: t('address'), value: address || t('notStated') },
    {
      label: t('phone'),
      value: workshop.phone ? (
        phoneHref(workshop.phone) ? (
          <a href={phoneHref(workshop.phone) as string} dir="ltr">
            {workshop.phone}
          </a>
        ) : (
          <span dir="ltr">{workshop.phone}</span>
        )
      ) : (
        t('notStated')
      ),
    },
    {
      label: t('website'),
      value: workshop.website ? (
        <a href={workshop.website} target="_blank" rel="nofollow noopener noreferrer">
          {workshop.website}
        </a>
      ) : (
        t('notStated')
      ),
    },
    { label: t('hoursLabel'), value: workshop.hours ?? t('notStated') },
    {
      label: t('source'),
      value: (
        <a href={workshop.sourceUrl} target="_blank" rel="nofollow noopener noreferrer">
          {workshop.sourceName}
        </a>
      ),
    },
    {
      label: t('verifiedAt'),
      value: workshop.verifiedAt
        ? new Date(workshop.verifiedAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB')
        : t('notStated'),
    },
  ];

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/${locale}/workshops`}>{t('crumb')}</Link>
        <span aria-hidden="true">/</span>
        <span dir="auto">{workshop.name}</span>
      </nav>

      <div className="ws-detail">
        <section className="ws-detail-main">
          {workshop.brand ? (
            <p className="ws-card-badge">
              <span>{workshop.brand}</span>
            </p>
          ) : null}
          <h1 dir="auto">{workshop.name}</h1>
          <ShareButton
            title={workshop.name}
            labels={{ share: ui('share'), shareCopied: ui('shareCopied') }}
          />
          {workshop.nameAr && workshop.nameAr !== workshop.name ? (
            <p className="lead" dir="auto">
              {workshop.nameAr}
            </p>
          ) : null}
          {address ? (
            <p className="ws-card-place" dir="auto">
              {address}
            </p>
          ) : null}

          {/* No total here: services, dealerServices and servicesStated
              are overlapping representations of the same facts, so
              summing them counted one service up to three times. */}
          <h2>{t('servicesLabel')}</h2>
          {workshop.services.length ? (
            <p className="ws-card-tags">
              {workshop.services.map((s) => (
                <span key={s}>
                  {[
                    'mechanical_maintenance',
                    'electrical_diagnostic',
                    'performance_tuning',
                    'exterior_styling',
                    'tires_wheels_alignment',
                    'protection_wraps_detailing',
                    'ac_cooling',
                  ].includes(s)
                    ? t(`service.${s}` as never)
                    : s}
                </span>
              ))}
            </p>
          ) : (
            <p className="ws-note">{t('notStated')}</p>
          )}
          {workshop.dealerServices.length ? (
            <p className="ws-card-tags">
              {workshop.dealerServices.map((s) => (
                <span key={s}>{t(`service.dealer_${s}` as never)}</span>
              ))}
            </p>
          ) : null}
          {workshop.servicesStated.length ? (
            <>
              <h3>{t('servicesStated')}</h3>
              <ul className="ws-detail-list" dir="auto">
                {workshop.servicesStated.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </>
          ) : null}
          <p className="ws-note">{t('railNote')}</p>
        </section>

        <aside className="ws-detail-side">
          <dl className="ws-detail-facts">
            {rows.map((row) => (
              <div key={row.label}>
                <dt>{row.label}</dt>
                <dd dir="auto">{row.value}</dd>
              </div>
            ))}
          </dl>
          <div className="ws-detail-actions">
            {phoneHref(workshop.phone) ? (
              <a className="btn primary" href={phoneHref(workshop.phone) as string}>
                {t('phone')}
              </a>
            ) : null}
            {mapsHref ? (
              <a
                className="btn ghost"
                href={mapsHref}
                target="_blank"
                rel="nofollow noopener noreferrer"
              >
                {t('directions')}
              </a>
            ) : null}
            {address ? (
              <CopyTextButton text={address} label={t('copyAddress')} copiedLabel={t('copied')} />
            ) : null}
            <Link className="btn ghost" href={`/${locale}/workshops`}>
              {t('backToWorkshops')}
            </Link>
          </div>
        </aside>
      </div>

      {related.length ? (
        <section className="ws-related">
          <h2>{t('related')}</h2>
          <ul className="ws-grid">
            {related.map((w) => (
              <li key={w.id}>
                <article className="ws-card">
                  <div className="ws-card-body">
                    {w.brand ? (
                      <p className="ws-card-badge">
                        <span>{w.brand}</span>
                      </p>
                    ) : null}
                    <h3 dir="auto">{w.name}</h3>
                    <p className="ws-card-place" dir="auto">
                      {[w.district, placeLabel(w.city, locale)].filter(Boolean).join(', ')}
                    </p>
                    {w.services.length ? (
                      <p className="ws-card-tags">
                        {w.services.map((s) => (
                          <span key={s}>{t(`service.${s}` as never)}</span>
                        ))}
                      </p>
                    ) : null}
                    {w.hours ? (
                      <p className="ws-note" dir="auto">
                        {w.hours}
                      </p>
                    ) : null}
                    {w.phone ? (
                      <p>
                        {phoneHref(w.phone) ? (
                          <a dir="ltr" href={phoneHref(w.phone) as string}>
                            {w.phone}
                          </a>
                        ) : (
                          <span dir="ltr">{w.phone}</span>
                        )}
                      </p>
                    ) : null}
                    <div className="ws-card-actions">
                      <Link className="btn ghost" href={`/${locale}/workshops/${w.id}`}>
                        {t('viewProfile')}
                      </Link>
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageShell>
  );
}
