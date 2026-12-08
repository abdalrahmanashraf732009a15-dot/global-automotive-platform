import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getVehicle, listVehicles, type VehiclePriceRow, type VehicleSpec } from '@/lib/api';
import { SourceLink } from '@gap/ui';
import PageShell from '@/components/PageShell';

type P = { params: Promise<{ locale: string; id: string }> };

// Static generation with 60s revalidation: metadata must be in the initial
// <head> (a slow async generateMetadata gets streamed into <body>, which
// Lighthouse and crawlers do not count). CI builds the web app with the API
// already running; unknown ids still render on demand (dynamicParams default).
export const revalidate = 60;
export async function generateStaticParams() {
  const { items } = await listVehicles();
  return items.flatMap((v) => [
    { locale: 'ar', id: v.id },
    { locale: 'en', id: v.id },
  ]);
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, id } = await params;
  const v = await getVehicle(id);
  if (!v) return {};
  const title = `${v.year ?? ''} ${v.make} ${v.model}`.trim();
  const t = await getTranslations({ locale, namespace: 'car' });
  return {
    title,
    // The car's own sentence. It used to be omitted because this generateMetadata awaits the
    // API and the tag landed in the body; the list's shell now waits for its facets, so the
    // metadata resolves with the shell and the tag is measured in the head.
    description: t('metaDescription', { car: title }),
    alternates: {
      canonical: `/${locale}/cars/${id}`,
      languages: { ar: `/ar/cars/${id}`, en: `/en/cars/${id}` },
    },
  };
}

/** The market names the catalogue serves, in Arabic. The database holds the English name
 *  only, and "ME" is not a market a shopper knows. */
const MARKET_AR: Record<string, string> = {
  EG: 'مصر',
  SA: 'السعودية',
  AE: 'الإمارات',
  KW: 'الكويت',
  QA: 'قطر',
  BH: 'البحرين',
  OM: 'عمان',
  ME: 'الشرق الأوسط',
  DE: 'ألمانيا',
};

/** A price the source printed, in the currency it printed it in. */
function priceText(price: VehiclePriceRow, locale: string): string {
  const amount = price.amountMin ?? price.amountMax;
  if (amount === null) return price.currency;
  try {
    return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', {
      style: 'currency',
      currency: price.currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount} ${price.currency}`;
  }
}

export default async function Car({ params }: P) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const v = await getVehicle(id);
  if (!v) notFound();
  const t = await getTranslations('car');
  // The Arabic name the manufacturer's own page prints, when there is one, exactly as the
  // catalogue list does: the detail page used to show the Latin name inside an Arabic page.
  const make = locale === 'ar' && v.makeNameAr ? v.makeNameAr : v.make;
  const model = locale === 'ar' && v.modelNameAr ? v.modelNameAr : v.model;
  const market = locale === 'ar' ? (MARKET_AR[v.market] ?? v.market) : v.market;

  /** Every specification row the API sent, including the ones the source does not publish:
   *  a missing value is a fact about the page, never a zero. */
  const specValue = (s: VehicleSpec): string => {
    if (s.state === 'value')
      return s.valueNumber !== null ? String(s.valueNumber) : (s.valueText ?? '');
    if (s.state === 'unavailable') return t('unknown');
    if (s.state === 'not_recorded') return t('notRecorded');
    if (s.state === 'not_applicable') return t('notApplicable');
    return t('unknownState');
  };

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: `${v.year ?? ''} ${v.make} ${v.model}`.trim(),
    brand: { '@type': 'Brand', name: v.make },
    model: v.model,
    ...(v.year === null ? {} : { vehicleModelDate: String(v.year) }),
    ...(v.prices.length === 0
      ? {}
      : {
          offers: {
            '@type': 'Offer',
            priceCurrency: v.prices[0].currency,
            price: v.prices[0].amountMin ?? v.prices[0].amountMax,
          },
        }),
  };
  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <p>
        <Link href={`/${locale}/cars`}>{t('back')}</Link>
      </p>
      <h1>
        <bdi>
          {v.year ?? t('yearUnknown')} {make} {model}
        </bdi>
      </h1>
      <p>
        <bdi>{v.variant}</bdi> · <bdi>{market}</bdi>
      </p>
      {v.media.length === 0 ? <p>{t('noMedia')}</p> : null}

      {v.prices.length === 0 ? null : (
        <>
          <h2>{t('prices')}</h2>
          <ul>
            {v.prices.map((p, i) => (
              <li key={`${p.currency}-${i}`}>
                <bdi>{priceText(p, locale)}</bdi>{' '}
                <small>{p.priceKind === 'official' ? t('priceOfficial') : t('priceDealer')}</small>
                {p.retrievedAt === null ? null : (
                  <small>
                    {' '}
                    {t('retrieved')} {p.retrievedAt.slice(0, 10)}
                  </small>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>{t('specs')}</h2>
      <p>
        {t('completeness', {
          value: v.completeness.value,
          total: v.completeness.total,
          unavailable: v.completeness.unavailable,
        })}
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">{t('specification')}</th>
            <th scope="col">{t('value')}</th>
            <th scope="col">{t('source')}</th>
          </tr>
        </thead>
        <tbody>
          {v.specs.map((s) => (
            <tr key={s.code}>
              <th scope="row">
                {s.name}
                {s.unit === null ? null : ` (${s.unit})`}
              </th>
              <td>
                <bdi>{specValue(s)}</bdi>
              </td>
              <td>
                {s.sourceUrl === null ? null : (
                  <a href={s.sourceUrl} rel="nofollow noopener" target="_blank">
                    {t('sourceLink')}
                  </a>
                )}
                {s.retrievedAt === null ? null : <small> {s.retrievedAt.slice(0, 10)}</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>{t('sources')}</h2>
      <ul>
        {v.sources.map((s) => (
          <li key={s.url ?? s.name}>
            <SourceLink
              name={s.name}
              url={s.url}
              retrieved={
                s.retrievedAt ? `${t('retrieved')} ${s.retrievedAt.slice(0, 10)}` : undefined
              }
            />
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
