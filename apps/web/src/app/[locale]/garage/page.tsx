import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';
import { GarageBoard } from '@/components/GarageBoard';
import { surfaceOpen } from '@/lib/surface-flags';
import { garageAddId, garageAddQuery } from '@/lib/garage-link';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

/* Surface/registration flags are deployment state, not build state: render
   per request so a branch-review build can never bake an open surface into
   a production response. The API and proxies remain the authority. */
export const dynamic = 'force-dynamic';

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
 * card grid and the activity panel. The full garage — saved cars with
 * add/edit/remove, saved builds, favorites and saved-post counters, recent
 * activity — is built behind the garage surface flag: open on a branch
 * review, hard-closed in production until the merge/publish decision. While
 * closed the frame stays, every counter is a real zero, the tabs are not
 * controls, and the empty state states the closed reason with real ways
 * forward instead of placeholder cars.
 */
/* One small mark per counter, as the reference draws them. The counters are real
   zeros, so the icon is the only thing the card adds. */
const STAT_ICONS = [
  <path
    key="v"
    d="M4 15l1.6-4.6A2 2 0 0 1 7.5 9h9a2 2 0 0 1 1.9 1.4L20 15v4h-2.5v-1.5h-11V19H4z"
  />,
  <path key="b" d="M12 3l7 4v10l-7 4-7-4V7zM5 7l7 4 7-4M12 11v10" />,
  <path key="s" d="M14.7 6.3a4 4 0 1 0 5 5L21 21l-2 1-9.7-9.7a4 4 0 0 1-5-5l2.4 2.4 2.6-2.6z" />,
  <path key="c" d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
];

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ add?: string | string[]; q?: string | string[] }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('pages.garage');
  const stats = t.raw('stats') as { label: string; value: string }[];
  const tabs = t.raw('tabs') as string[];
  const activity = t.raw('activity') as {
    title: string;
    empty: string;
    closedTitle: string;
    closedBody: string;
  };
  /* The board/closed-state strings live under pages.garage.activity in both
     message bundles; reading them from pages.garage rendered the key paths
     themselves (pages.garage.loading, …) instead of the words. */
  const boardT = await getTranslations('pages.garage.activity');
  const garageOpen = surfaceOpen('garage');
  const boardLabels = Object.fromEntries(
    [
      'loading',
      'loadError',
      'retry',
      'signInPrompt',
      'signIn',
      'emptyTitle',
      'emptyBody',
      'addTitle',
      'searchLabel',
      'searchPlaceholder',
      'searchHint',
      'searching',
      'noResults',
      'searchError',
      'chooseCar',
      'nickname',
      'colorName',
      'notes',
      'isPublic',
      'addButton',
      'adding',
      'added',
      'addError',
      'edit',
      'save',
      'saving',
      'cancel',
      'remove',
      'removeConfirm',
      'removed',
      'saveError',
      'buildsTitle',
      'buildsEmpty',
      'visibilityPrivate',
      'visibilityPublic',
      'visibilityUnlisted',
      'statVehicles',
      'statBuilds',
      'statFavorites',
      'statSaves',
      'tabAll',
      'tabCars',
      'tabBuilds',
      'activityTitle',
      'activityEmpty',
      'activityVehicle',
      'activityBuild',
      'publicBadge',
      'privateBadge',
      'forbidden',
      'compareAdd',
      'compareRemove',
      'compareTrayTitle',
      'compareTrayEmpty',
      'compareNeedOne',
      'compareFull',
      'compareClear',
      'compareAddCar',
      'compareNow',
      'toStudio',
    ].map((k) => [k, k === 'toStudio' ? t(k as never) : boardT(k as never)]),
  );

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('crumb')}</span>
      </nav>

      <div className="sec-head">
        <h1>{t('title')}</h1>
        <p className="lead">{t('lead')}</p>
      </div>

      {garageOpen ? (
        <GarageBoard
          locale={locale}
          labels={boardLabels}
          initialCandidateId={garageAddId(query.add)}
          initialQuery={garageAddQuery(query.q)}
        />
      ) : (
        <>
          <ul className="statrow">
            {stats.map((s, i) => (
              <li key={s.label}>
                <span className="stat-label">
                  <svg
                    viewBox="0 0 24 24"
                    width={16}
                    height={16}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="stat-icon"
                  >
                    {STAT_ICONS[i % STAT_ICONS.length]}
                  </svg>
                  {s.label}
                </span>
                <b dir="ltr">{s.value}</b>
              </li>
            ))}
          </ul>

          <ul className="gtabs">
            {tabs.map((tab) => (
              <li key={tab}>
                <span>{tab}</span>
              </li>
            ))}
          </ul>

          <StateBlock
            kind="empty"
            title={activity.closedTitle}
            body={activity.closedBody}
            actions={
              <>
                <Link className="btn primary" href={`/${locale}/cars`}>
                  {t('toCatalogue')}
                </Link>
                <Link className="btn ghost" href={`/${locale}/studio`}>
                  {t('toStudio')}
                </Link>
              </>
            }
          />

          <section className="gpanel" aria-labelledby="garage-activity-title">
            <h2 id="garage-activity-title">{activity.title}</h2>
            <p>{activity.empty}</p>
          </section>
        </>
      )}
    </PageShell>
  );
}
