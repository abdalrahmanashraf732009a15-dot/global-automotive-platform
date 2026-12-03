import { getTranslations, setRequestLocale } from 'next-intl/server';
import licenses from '../../../../../../docs/licenses/3d-models.json';

import StudioViewer from '@/components/StudioViewer';

export default async function Studio({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('studio');
  return (
    <>
      <h1>{t('title')}</h1>
      <p>
        <span className="note">{t('spike')}</span>
      </p>
      <StudioViewer
        labels={{
          model: t('model'),
          lod: t('lod'),
          coupe: t('coupe'),
          suv: t('suv'),
          loading: t('loading'),
          stats: t('stats'),
        }}
      />
      <h2>{t('credits')}</h2>
      <ul>
        {licenses.assets.map((a) => (
          <li key={a.id} dir="ltr">
            {a.attributionText}
          </li>
        ))}
      </ul>
    </>
  );
}
