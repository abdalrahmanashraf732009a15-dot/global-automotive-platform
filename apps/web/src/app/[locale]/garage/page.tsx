import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { GarageBoard } from '@/components/GarageBoard';
import { LockedSurface, PageHero } from '@/components/ApprovedVisual';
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
  return {
    title: t('title'),
    description: surfaceOpen('garage') ? t('lead') : t('leadClosed'),
    robots: { index: false, follow: false },
  };
}

/**
 * My Garage (design page 8).
 *
 * The design's frame: breadcrumb, title, four counters, the section tabs, the
 * card grid and the activity panel. The full garage — saved cars with
 * add/edit/remove, saved builds, favorites and saved-post counters, recent
 * activity — is built behind the garage surface flag: open on a branch
 * review, hard-closed in production until the merge/publish decision. While
 * closed the page is an honest closed state only: no zero counters, no
 * tabs (there is no favourites list to tab to), no empty activity panel —
 * just the closed reason with real ways forward.
 */

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    add?: string | string[];
    q?: string | string[];
    tab?: string | string[];
  }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('pages.garage');
  const activity = t.raw('activity') as {
    closedTitle: string;
    closedBody: string;
  };
  /* The board/closed-state strings live under pages.garage.activity in both
     message bundles; reading them from pages.garage rendered the key paths
     themselves (pages.garage.loading, …) instead of the words. */
  const boardT = await getTranslations('pages.garage.activity');
  const v = await getTranslations('vision');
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
      'tabSaved',
      'favoritesTitle',
      'favoritesEmpty',
      'favoriteUnnamed',
      'removeFavorite',
      'savedPostsTitle',
      'savedPostsEmpty',
      'savedPhotoPost',
      'removeSavedPost',
      'savedRemoved',
      'loadMore',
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

      {garageOpen ? <PageHero title={t('title')} lead={t('lead')} /> : null}

      {garageOpen ? (
        <GarageBoard
          locale={locale}
          labels={boardLabels}
          initialCandidateId={garageAddId(query.add)}
          initialQuery={garageAddQuery(query.q)}
          initialTab={query.tab === 'saved' ? 'saved' : 'all'}
        />
      ) : (
        <LockedSurface
          locale={locale}
          heading={t('title')}
          title={activity.closedTitle}
          body={activity.closedBody}
          badge={v('visualLockedBadge')}
          note={v('visualLockedNote')}
          tabs={[boardT('tabAll'), boardT('tabCars'), boardT('tabBuilds'), boardT('tabSaved')]}
          cards={[boardT('statVehicles'), boardT('statBuilds'), boardT('statFavorites')]}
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
      )}
    </PageShell>
  );
}
