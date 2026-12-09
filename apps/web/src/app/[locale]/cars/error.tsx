'use client';

import { useTranslations } from 'next-intl';

/** A failed read of the catalogue. Nothing was changed, and the button re-runs the request
 *  rather than telling the visitor to reload the page themselves. */
export default function CarsError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('cars');
  return (
    <div role="alert" data-cars-error="true">
      <p>
        <strong>{t('errorTitle')}</strong>
      </p>
      <p>{t('errorHint')}</p>
      <button type="button" onClick={() => reset()}>
        {t('retry')}
      </button>
    </div>
  );
}
