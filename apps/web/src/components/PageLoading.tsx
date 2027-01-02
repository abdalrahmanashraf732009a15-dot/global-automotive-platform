import { getTranslations } from 'next-intl/server';

/**
 * The shared route loading state: same skeleton/live-region pattern the
 * catalogue and search pages already use, so a slow API never leaves a
 * navigation hanging on the previous page with no sign anything is coming.
 * Server component: the skeleton is in the first HTML.
 */
export async function PageLoading() {
  const t = await getTranslations('states');
  return (
    <div className="wrap page" role="status" aria-live="polite" aria-busy="true">
      <p className="sr-only">{t('loadingPage')}</p>
      <div className="skeleton skeleton-hero" aria-hidden="true" />
      <div className="skeleton skeleton-line" style={{ width: '38%' }} aria-hidden="true" />
      <div className="skeleton skeleton-line" style={{ width: '72%' }} aria-hidden="true" />
      <div className="grid" style={{ marginTop: 'var(--gap-space-6)' }} aria-hidden="true">
        <div className="skeleton skeleton-card" />
        <div className="skeleton skeleton-card" />
        <div className="skeleton skeleton-card" />
      </div>
    </div>
  );
}
