import { getTranslations } from 'next-intl/server';

/** Shown while the catalogue is being read. A sentence, not rows of placeholder cars: a
 *  dummy row is a lie about the catalogue, and a skeleton row is the same lie in grey. */
export default async function LoadingCars() {
  const t = await getTranslations('cars');
  return (
    <p role="status" aria-live="polite" data-cars-loading="true">
      {t('loading')}
    </p>
  );
}
