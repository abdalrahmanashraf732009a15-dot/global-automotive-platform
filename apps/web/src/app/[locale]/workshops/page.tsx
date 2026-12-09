import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.workshops' });
  return { title: t('title'), description: t('lead') };
}

/**
 * Workshops & Services (design page 6).
 *
 * The design's frame: breadcrumb, title, the search row with the country, city
 * and radius fields, the count and the map link, then the filter rail and the
 * results area. There are no workshops in the database, so every count is a real
 * zero, the controls are present but disabled, and the results area holds one
 * honest empty state. A control that looks live but filters nothing would be a
 * promise the page cannot keep, so each one says it is not active yet.
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.workshops');
  const fields = t.raw('fields') as { label: string; options: string[] }[];
  const rail = t.raw('rail') as { title: string; items: string[] }[];
  const state = t.raw('state') as { title: string; body: string };
  const count = 0;

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('crumb')}</span>
      </nav>

      <h1>{t('title')}</h1>
      <p className="lead">{t('lead')}</p>

      <form className="secbar" aria-describedby="workshops-bar-note">
        {fields.map((f) => (
          <label className="secbar-field" key={f.label}>
            <span>{f.label}</span>
            <select disabled defaultValue={f.options[0]}>
              {f.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="secbar-field secbar-search">
          <span>{t('searchLabel')}</span>
          <input type="search" placeholder={t('searchPlaceholder')} disabled />
        </label>
        <button className="btn primary" type="submit" disabled>
          {t('search')}
        </button>
        <span className="secbar-count">
          <b dir="ltr">{count}</b> {t('countLabel')}
        </span>
      </form>
      <p className="secbar-note" id="workshops-bar-note">
        {t('barNote')}
      </p>

      <div className="sect">
        <aside className="sect-rail" aria-label={t('railTitle')}>
          <h2>{t('railTitle')}</h2>
          {rail.map((g) => (
            <div className="sect-group" key={g.title}>
              <h3>{g.title}</h3>
              <ul>
                {g.items.map((i) => (
                  <li key={i}>
                    <span>{i}</span>
                    <b className="c" dir="ltr">
                      0
                    </b>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="sect-note">{t('railNote')}</p>
        </aside>

        <div className="sect-main">
          <StateBlock kind="empty" title={state.title} body={state.body} />
        </div>
      </div>
    </PageShell>
  );
}
