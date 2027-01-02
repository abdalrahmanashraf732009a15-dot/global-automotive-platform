import { getTranslations } from 'next-intl/server';

/**
 * The catalogue's own loading state.
 *
 * The search page already had one and the catalogue did not, so a slow API
 * left the catalogue — the page every filter link lands on — blank while the
 * same wait on /search showed the shape of the answer. Next renders this
 * while the route's server work is in flight; it is a server component, so
 * the skeleton is in the first HTML, and it carries the same live region the
 * search loading state does so the reader is told the page is loading.
 *
 * It lives in the (list) route group on purpose: a loading.tsx in cars/
 * itself also wraps cars/[id], so its Suspense shell flushed as 200 before
 * an unknown id could throw notFound() — a soft 404. Scoped to the list,
 * the skeleton stays and the detail route answers a real 404.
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
