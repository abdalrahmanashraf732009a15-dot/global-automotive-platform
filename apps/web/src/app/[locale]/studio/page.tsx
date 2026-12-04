import { getTranslations, setRequestLocale } from 'next-intl/server';
import licenses from '../../../../../../docs/licenses/3d-models.json';

import StudioViewer from '@/components/StudioViewerLazy';

export default async function Studio({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('studio');
  return (
    <div className="wrap page">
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
          placeholder: t('placeholder'),
          stats: t('stats'),
          paint: t('paint'),
          paints: {
            red: t('paints.red'),
            blue: t('paints.blue'),
            yellow: t('paints.yellow'),
            green: t('paints.green'),
            silver: t('paints.silver'),
            matte: t('paints.matte'),
          },
          wheels: t('wheels'),
          wheelOriginal: t('wheelOriginal'),
          wheelAero: t('wheelAero'),
          wheelSpoke: t('wheelSpoke'),
          env: t('env'),
          envStudio: t('envStudio'),
          envOutdoor: t('envOutdoor'),
          quality: t('quality'),
          qAuto: t('qAuto'),
          qLow: t('qLow'),
          qMedium: t('qMedium'),
          qHigh: t('qHigh'),
          lodAuto: t('lodAuto'),
          active: t('active'),
          measureTitle: t('measureTitle'),
          copyJson: t('copyJson'),
          copyRow: t('copyRow'),
          copied: t('copied'),
          measuring: t('measuring'),
          canvasHint: t('canvasHint'),
          webglUnavailable: t('webglUnavailable'),
          contextLost: t('contextLost'),
        }}
      />
      <h2>{t('credits')}</h2>
      {/* The attribution text carries long licence URLs. Without this they push the
          page wider than a phone, and the studio scrolls sideways on mobile. */}
      <ul className="credits">
        {licenses.assets.map((a) => (
          <li key={a.id} dir="ltr">
            {a.attributionText}
          </li>
        ))}
      </ul>
    </div>
  );
}
