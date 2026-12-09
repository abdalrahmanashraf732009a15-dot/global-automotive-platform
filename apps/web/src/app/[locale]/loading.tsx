import { getTranslations } from 'next-intl/server';

/**
 * The route-level loading state.
 *
 * Next renders this while a route's server work is in flight, so a slow page
 * shows the shape of the page instead of a blank screen. It is a server
 * component: the skeleton is in the first HTML, not painted after hydration.
 */
export default async function Loading() {
  const t = await getTranslations('states');
  return (
    <div className="wrap page" role="status" aria-live="polite" aria-busy="true">
      <p className="sr-only">{t('loadingPage')}</p>
      <div className="skeleton skeleton-hero" aria-hidden="true" />
      <div className="skeleton skeleton-line" style={{ width: '42%' }} aria-hidden="true" />
      <div className="skeleton skeleton-line" style={{ width: '68%' }} aria-hidden="true" />
      <div className="grid" style={{ marginTop: 'var(--gap-space-6)' }} aria-hidden="true">
        <div className="skeleton skeleton-card" />
        <div className="skeleton skeleton-card" />
        <div className="skeleton skeleton-card" />
      </div>
    </div>
  );
}
