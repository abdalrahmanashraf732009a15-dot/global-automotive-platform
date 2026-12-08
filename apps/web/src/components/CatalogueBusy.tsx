import { getTranslations } from 'next-intl/server';

/**
 * The API answered 429: it is busy, not broken. A reader who opened one page too many gets a
 * sentence that says so, the same filters they came with, and a link that asks again.
 *
 * This is a state of the route rather than an error: rendering it instead of throwing keeps a
 * limit the reader can wait out from answering 500 with "the catalogue could not be loaded",
 * which was the wrong fact and blamed the wrong thing.
 */
export default async function CatalogueBusy({
  locale,
  retryHref,
}: {
  locale: string;
  retryHref: string;
}) {
  const t = await getTranslations({ locale, namespace: 'cars' });
  return (
    <div className="wrap page" role="status">
      <h1>{t('busyTitle')}</h1>
      <p>{t('busyBody')}</p>
      <a href={retryHref}>{t('retry')}</a>
    </div>
  );
}
