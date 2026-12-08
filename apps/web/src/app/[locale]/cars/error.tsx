'use client';

import { useTranslations } from 'next-intl';

/** The catalogue could not be loaded. The page asks the API for its list, so an API that does
 *  not answer is a state of this route, not an empty catalogue: say so, and offer the retry
 *  rather than a page that quietly claims there are no cars. */
export default function CarsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('cars');
  return (
    <div className="wrap page" role="alert">
      <h1>{t('errorTitle')}</h1>
      <p>{t('errorBody')}</p>
      <button type="button" onClick={reset}>
        {t('retry')}
      </button>
    </div>
  );
}
