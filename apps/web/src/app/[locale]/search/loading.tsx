import { getTranslations } from 'next-intl/server';

/**
 * The advanced search's own loading state.
 *
 * Next renders this while the route's server work is in flight, so a slow API
 * shows the shape of the answer (the filter row and the grid) instead of a blank
 * screen. It is a server component, so the skeleton is in the first HTML rather
 * than painted after hydration, and it carries the same live region the page does
 * so the reader is told the page is loading rather than hearing nothing.
 */
export default async function Loading() {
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
