import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { Latin, Mixed } from '@/components/werks/Mixed';
import {
  CAT57,
  CAT57_STATS,
  cat57Kind,
  cat57Market,
  cat57Photo,
  cat57SpecLabel,
} from '@/lib/catalogue-57';

/* The 57-model research catalogue, inside the site.
 *
 * It is a preview route: it reads its own data file (`data/catalogue-57.json`) and
 * its own pictures, and it changes nothing the rest of the site shows. Every figure
 * on the page is counted from those records, and every fact is the source
 * document's own wording with the document and the page it came from printed under
 * the car. A record that carries no price prints no price.
 *
 * The pictures are drawn, not photographed: each card says so, because the site's
 * real photography is a separate, licensed set and these are not part of it.
 */

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.catalogue' });
  return { title: t('title'), description: t('lead') };
}

function anchor(make: string): string {
  return `make-${make.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.catalogue');
  const ar = locale === 'ar';
  const brands = [...new Set(CAT57.map((v) => v.make))];
  const stats = [
    { label: t('statsModels'), value: CAT57_STATS.models },
    { label: t('statsTrims'), value: CAT57_STATS.trims },
    { label: t('statsFacts'), value: CAT57_STATS.facts },
    { label: t('statsBrands'), value: CAT57_STATS.brands },
    { label: t('statsMarkets'), value: CAT57_STATS.markets },
  ];

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('crumb')}</span>
      </nav>

      <h1>{t('title')}</h1>
      <p className="lead">{t('lead')}</p>
      <p className="cat57-note" role="note">
        {t('imageNote')}
      </p>
      {ar ? null : <p className="cat57-note">{t('enNote')}</p>}

      <ul className="cat57-stats">
        {stats.map((s) => (
          <li key={s.label}>
            <b>
              <Latin>{s.value}</Latin>
            </b>
            <span>{s.label}</span>
          </li>
        ))}
      </ul>

      <nav className="cat57-jump" aria-label={t('jump')}>
        <span>{t('jump')}</span>
        {brands.map((b) => (
          <a key={b} href={`#${anchor(b)}`}>
            {b}
          </a>
        ))}
      </nav>

      {brands.map((brand) => {
        const models = CAT57.filter((v) => v.make === brand);
        return (
          <section
            key={brand}
            id={anchor(brand)}
            className="cat57-brand"
            aria-labelledby={`${anchor(brand)}-h`}
          >
            <h2 id={`${anchor(brand)}-h`}>
              {brand} <span className="cat57-count">{models.length}</span>
            </h2>
            <ul className="cat57-grid">
              {models.map((v) => (
                <li key={v.id} className="cat57-card">
                  <div className="cat57-media">
                    <img
                      src={cat57Photo(v.image)}
                      alt={`${t('illustrative')} · ${v.make} ${v.model}`}
                      width={900}
                      height={600}
                      loading="lazy"
                    />
                    <span className="cat57-flag">{t('illustrative')}</span>
                  </div>
                  <div className="cat57-body">
                    <h3>
                      {v.make} {v.model}
                    </h3>
                    <ul className="cat57-chips">
                      {/* 31 of the 57 records carry no model year: the chip is
                          left out rather than drawn empty, because a record's
                          missing field is not a fact about the car. */}
                      {v.year ? (
                        <li>
                          <Latin>{v.year}</Latin>
                        </li>
                      ) : null}
                      <li>{cat57Kind(v.kind, locale)}</li>
                      <li>{cat57Market(v.market, locale)}</li>
                    </ul>
                    <p className="cat57-src">
                      <Mixed text={v.sourceType} /> · <Mixed text={v.location} />
                    </p>
                    <p className="cat57-src">
                      {t('checked')} <bdi className="cat57-date">{v.checked}</bdi> ·{' '}
                      <a href={v.source} rel="noreferrer noopener" target="_blank">
                        {hostOf(v.source)}
                      </a>
                    </p>
                    {v.note ? (
                      <p className="cat57-record-note">
                        <Mixed text={v.note} />
                      </p>
                    ) : null}
                    {v.variants.map((variant) => (
                      <details key={`${v.id}-${variant.name}`} className="cat57-variant">
                        <summary>
                          <Latin>{variant.name}</Latin>
                          <span>
                            <Latin>{variant.specs.length}</Latin> {t('facts')}
                          </span>
                        </summary>
                        <dl className="cat57-specs">
                          {variant.specs.map((s) => (
                            <div key={`${variant.name}-${s.label}`} className="cat57-spec">
                              <dt>{cat57SpecLabel(s.label, locale)}</dt>
                              <dd dir="auto">{ar ? <Mixed text={s.value} /> : s.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </details>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </PageShell>
  );
}
