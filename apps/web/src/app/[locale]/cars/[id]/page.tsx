import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getVehicle, listVehicles, type VehicleSpec, type VehicleSpecValue } from '@/lib/api';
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
  // Unknown ids are answered here rather than in the component: a notFound() thrown after
  // the shell has started streaming leaves the response at 200 with a 404 page inside it.
  if (!v) notFound();
  const title = v.year === null ? `${v.make} ${v.model}` : `${v.year} ${v.make} ${v.model}`;
  return {
    title,
    // No page-level description: metadata resolved from an async generateMetadata is
    // streamed into <body>, where Lighthouse (and some crawlers) do not count it. The
    // layout's static description stays in <head>.
    alternates: {
      canonical: `/${locale}/cars/${id}`,
      languages: { ar: `/ar/cars/${id}`, en: `/en/cars/${id}` },
    },
  };
}

function fmtNumber(locale: string, n: number | null): string | null {
  if (n === null || Number.isNaN(n)) return null;
  return new Intl.NumberFormat(locale).format(n);
}

export default async function Car({ params }: P) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const v = await getVehicle(id);
  if (!v) notFound();
  const t = await getTranslations('car');

  const num = (n: number | null) => fmtNumber(locale, n);
  const value = (s: {
    valueNumber: number | null;
    valueText: string | null;
    unit: string | null;
  }) => {
    if (s.valueNumber !== null) {
      const n = num(s.valueNumber);
      return s.unit ? `${n} ${s.unit}` : n;
    }
    return s.valueText;
  };

  const yearText = v.year === null ? t('yearNotStated') : String(v.year);
  const generation =
    v.generations.find((g) => g.modelYear === v.year && g.market === v.market) ??
    v.generations[0] ??
    null;
  const generationText = generation
    ? [
        generation.code,
        generation.startYear || generation.endYear
          ? `${generation.startYear ?? '…'}–${generation.endYear ?? '…'}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

  // Specifications are grouped by their definition's category; a specification with no
  // category sits under "Other". Nothing is rendered for a category with no rows.
  const byCategory = new Map<string, VehicleSpec[]>();
  for (const sp of v.specs) {
    const key = sp.category ?? 'other';
    const list = byCategory.get(key) ?? [];
    list.push(sp);
    byCategory.set(key, list);
  }

  // Trim comparison, with a rule that only ever compares like with like: configurations
  // of the same model, in the same market, in the same model year, and only specifications
  // where at least one of them actually holds a value. A missing value is printed as
  // "not recorded"; it is never filled in or treated as zero.
  const comparable = v.trims.filter(
    (tr) => tr.modelYear === v.year && tr.market === v.market && tr.specs.length > 0,
  );
  const compareCodes: { code: string; name: string; unit: string | null }[] = [];
  if (comparable.length > 1) {
    const seen = new Set<string>();
    for (const tr of comparable) {
      for (const sp of tr.specs) {
        if (seen.has(sp.code)) continue;
        seen.add(sp.code);
        compareCodes.push({ code: sp.code, name: sp.name, unit: sp.unit });
      }
    }
  }
  const compareValue = (tr: { specs: VehicleSpecValue[] }, code: string) => {
    const found = tr.specs.find((sp) => sp.code === code);
    return found ? value(found) : null;
  };

  // Related cars, with a documented rule: the other configurations of this same model in
  // this same market, newest model year first. Nothing is suggested outside the model, and
  // the section is left out entirely when the model has no other configuration.
  const related = v.trims
    .filter((tr) => !tr.current && tr.market === v.market)
    .sort((a, b) => (b.modelYear ?? 0) - (a.modelYear ?? 0))
    .slice(0, 6);

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: `${yearText} ${v.make} ${v.model}`,
    brand: { '@type': 'Brand', name: v.make },
    model: v.model,
    ...(v.year === null ? {} : { vehicleModelDate: String(v.year) }),
  };

  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <p>
        <Link href={`/${locale}/cars`}>{t('back')}</Link>
      </p>

      <header className="car-identity">
        <h1>
          <bdi>
            {yearText} {v.make} {v.model}
          </bdi>
        </h1>
        <dl className="car-facts">
          <div>
            <dt>{t('trim')}</dt>
            <dd>
              <bdi>{v.trim ?? t('unknown')}</bdi>
            </dd>
          </div>
          <div>
            <dt>{t('marketLabel')}</dt>
            <dd>
              <bdi>{v.marketName || v.market}</bdi>
            </dd>
          </div>
          <div>
            <dt>{t('bodyStyle')}</dt>
            <dd>
              <bdi>{v.bodyStyle ?? t('unknown')}</bdi>
            </dd>
          </div>
          <div>
            <dt>{t('generation')}</dt>
            <dd>
              <bdi>{generationText ?? t('unknown')}</bdi>
            </dd>
          </div>
          <div>
            <dt>{t('specCount')}</dt>
            <dd>
              <bdi>{num(v.specCount)}</bdi>
            </dd>
          </div>
          <div>
            <dt>{t('lastUpdated')}</dt>
            <dd>
              <bdi dir="ltr">{v.updatedAt ? v.updatedAt.slice(0, 10) : t('unknown')}</bdi>
            </dd>
          </div>
        </dl>
        {v.verificationStatus === 'verified' ? (
          <span className="badge">{t('verified')}</span>
        ) : null}
        <p>{t('noMedia')}</p>
      </header>

      {v.generations.length > 0 ? (
        <section>
          <h2>{t('generations')}</h2>
          <table>
            <thead>
              <tr>
                <th scope="col">{t('generation')}</th>
                <th scope="col">{t('productionYears')}</th>
                <th scope="col">{t('modelYear')}</th>
                <th scope="col">{t('marketLabel')}</th>
              </tr>
            </thead>
            <tbody>
              {v.generations.map((g, i) => (
                <tr key={`${g.code ?? 'gen'}-${g.market}-${g.modelYear ?? 'na'}-${i}`}>
                  <td>
                    <bdi>{g.code ?? t('unknown')}</bdi>
                  </td>
                  <td>
                    <bdi dir="ltr">
                      {g.startYear ?? '…'}–{g.endYear ?? '…'}
                    </bdi>
                  </td>
                  <td>
                    <bdi>{g.modelYear ?? t('unknown')}</bdi>
                  </td>
                  <td>
                    <bdi>{g.market}</bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <section>
        <h2>{t('specs')}</h2>
        {v.specs.length === 0 ? (
          <p>{t('noSpecs')}</p>
        ) : (
          <>
            <p className="section-note">{t('specsNote')}</p>
            {[...byCategory.entries()].map(([category, list]) => (
              <div
                className="table-scroll"
                key={category}
                role="region"
                aria-label={category === 'other' ? t('otherCategory') : category}
                tabIndex={0}
              >
                <table className="spec-table">
                  <caption>{category === 'other' ? t('otherCategory') : category}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('specName')}</th>
                      <th scope="col">{t('specValue')}</th>
                      <th scope="col">{t('specState')}</th>
                      <th scope="col">{t('sources')}</th>
                      <th scope="col">{t('lastUpdated')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((sp) => (
                      <tr key={sp.code}>
                        <th scope="row">
                          <bdi>{sp.name}</bdi>
                        </th>
                        <td>
                          <bdi dir="ltr">{value(sp) ?? t('notRecorded')}</bdi>
                        </td>
                        <td className="spec-state">
                          <bdi>
                            {sp.state === 'value' ? sp.verificationStatus : t('notRecorded')}
                          </bdi>
                        </td>
                        <td>
                          {sp.sourceName ? (
                            <SourceLink
                              name={sp.sourceName}
                              url={sp.sourceUrl}
                              retrieved={
                                sp.retrievedAt
                                  ? `${t('retrieved')} ${sp.retrievedAt.slice(0, 10)}`
                                  : undefined
                              }
                            />
                          ) : (
                            t('unknown')
                          )}
                        </td>
                        <td>
                          <bdi dir="ltr">{sp.updatedAt.slice(0, 10)}</bdi>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </>
        )}
      </section>

      {compareCodes.length > 0 ? (
        <section>
          <h2>{t('comparison')}</h2>
          <p className="section-note">{t('comparisonRule')}</p>
          <div className="table-scroll" role="region" aria-label={t('comparison')} tabIndex={0}>
            <table className="compare-table">
              <thead>
                <tr>
                  <th scope="col">{t('specName')}</th>
                  {comparable.map((tr) => (
                    <th scope="col" key={tr.id}>
                      <bdi>{tr.trim ?? t('unknown')}</bdi>
                      {tr.current ? <span className="compare-state">{t('current')}</span> : null}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {compareCodes.map((c) => (
                  <tr key={c.code}>
                    <th scope="row">
                      <bdi>{c.name}</bdi>
                    </th>
                    {comparable.map((tr) => (
                      <td key={tr.id}>
                        <bdi dir="ltr">{compareValue(tr, c.code) ?? t('notRecorded')}</bdi>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {related.length > 0 ? (
        <section>
          <h2>{t('related')}</h2>
          <p className="section-note">{t('relatedRule')}</p>
          <ul className="related-list">
            {related.map((tr) => (
              <li key={tr.id}>
                <Link href={`/${locale}/cars/${tr.id}`}>
                  <bdi>
                    {tr.modelYear ?? t('yearNotStated')} {v.make} {v.model}{' '}
                    {tr.trim ? `· ${tr.trim}` : ''}
                  </bdi>
                </Link>{' '}
                <span className="spec-count">
                  {num(tr.specCount)} {t('specCountSuffix')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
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
      </section>
    </PageShell>
  );
}
