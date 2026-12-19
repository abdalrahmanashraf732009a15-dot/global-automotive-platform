import { getTranslations } from 'next-intl/server';

/**
 * The route-level loading state.
 *
 * It used to live once in `app/[locale]/loading.tsx`. That file made Next wrap
 * every route under the locale in one Suspense boundary, and a boundary sends
 * the response head before the page has rendered: an unknown car id and an
 * unknown URL were answered `200 OK` with the 404 arriving inside the stream,
 * because the status had already been decided. Both are now rendered by pages
 * that call notFound(), so no boundary may sit above them - which is why this
 * component is imported by each segment's own loading.tsx and not by the locale
 * root. A segment that answers a not-found must not carry one.
 *
 * It is a server component: the skeleton is in the first HTML, not painted
 * after hydration.
 */
export default async function PageSkeleton() {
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
