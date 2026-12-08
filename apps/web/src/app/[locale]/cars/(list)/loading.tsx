import { useTranslations } from 'next-intl';
import PageShell from '@/components/PageShell';

/** What the route shows while the API answers. The list is fetched per request, so a slow
 *  catalogue is a visible state rather than a blank page. */
export default function LoadingCars() {
  const t = useTranslations('cars');
  return (
    <PageShell>
      <p role="status">{t('loading')}</p>
    </PageShell>
  );
}
