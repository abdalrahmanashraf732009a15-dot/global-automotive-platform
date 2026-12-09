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
  const t = await getTranslations({ locale, namespace: 'pages.garage' });
  /* Deferred from Phase 1: kept as a reference, not indexed, nothing links here. */
  return { title: t('title'), description: t('lead'), robots: { index: false, follow: false } };
}

/**
 * My Garage (design page 8).
 *
 * The design's frame: breadcrumb, title, four counters, the section tabs, the
 * card grid and the activity panel. Accounts are out of this phase, so every
 * counter is a real zero and the grid holds one honest empty state instead of
 * placeholder cars. The tabs are not controls: a tab that cannot show anything
 * would promise a filter the page cannot keep.
 */
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.garage');
  const stats = t.raw('stats') as { label: string; value: string }[];
  const tabs = t.raw('tabs') as string[];
  const state = t.raw('state') as { title: string; body: string };
  const activity = t.raw('activity') as { title: string; empty: string };

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('crumb')}</span>
      </nav>

      {/* No "add a vehicle" control: the audit is explicit that the button must not
        appear until there is an approved, working account system behind it, and there
        is none yet. The page is deferred, so the control is gone rather than disabled. */}
      <div className="sec-head">
        <h1>{t('title')}</h1>
        <p className="lead">{t('lead')}</p>
      </div>

      <ul className="statrow">
        {stats.map((s) => (
          <li key={s.label}>
            <span>{s.label}</span>
            <b dir="ltr">{s.value}</b>
          </li>
        ))}
      </ul>

      <ul className="gtabs">
        {tabs.map((tab, i) => (
          <li key={tab}>
            <span
              className={i === 0 ? 'on' : undefined}
              aria-current={i === 0 ? 'true' : undefined}
            >
              {tab}
            </span>
          </li>
        ))}
      </ul>

      <StateBlock kind="empty" title={state.title} body={state.body} />

      <section className="gpanel" aria-labelledby="garage-activity-title">
        <h2 id="garage-activity-title">{activity.title}</h2>
        <p>{activity.empty}</p>
      </section>
    </PageShell>
  );
}
