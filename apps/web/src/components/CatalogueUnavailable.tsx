import { getTranslations } from 'next-intl/server';

/**
 * The catalogue could not be loaded, said by the page itself.
 *
 * The route's error boundary is a client component, so the 500 it answers renders nothing
 * without JavaScript: measured on this branch, the whole <body> held the page title and nothing
 * else. So the page renders this panel on the server when the API does not answer, and the
 * retry is a plain link that reloads the route instead of a button that needs scripting.
 * error.tsx keeps its button for errors raised after hydration, where scripting is running.
 */
export default async function CatalogueUnavailable({
  locale,
  basePath,
}: {
  locale: string;
  basePath: string;
}) {
  const t = await getTranslations({ locale, namespace: 'cars' });
  return (
    <div role="alert">
      <h1>{t('errorTitle')}</h1>
      <p>{t('errorBody')}</p>
      <p>
        <a className="btn" href={basePath}>
          {t('retry')}
        </a>
      </p>
    </div>
  );
}
