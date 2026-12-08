import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import licenses from '../../../../../../docs/licenses/3d-models.json';
import { isApprovedForProduction } from '@/lib/asset-approval';

import StudioPresetsFromParams from '@/components/StudioPresetsFromParams';
import StudioLaunch from '@/components/StudioLaunch';
import PageShell from '@/components/PageShell';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'studio' });
  return { description: t('description') };
}

export default async function Studio({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('studio');
  /* The badge is data-driven: it stays on for every asset whose licence record does
     not say it is approved for production, which is every asset today. It is not a
     lock anyone can forget to remove - approving the asset in docs/licenses/3d-models.json
     is what turns it off. */
  const assets = (licenses as { assets: { id: string; type?: string; approvalStatus?: string }[] })
    .assets;
  /* Only the 3D models decide the badge: the badge says the model is not a catalogue
     vehicle, and the font and environment records in the same file are not vehicles. */
  const placeholders = assets.filter(
    (a) => a.type === '3d-model' && !isApprovedForProduction(a.approvalStatus),
  );
  return (
    <PageShell>
      <h1>{t('title')}</h1>
      <p>
        <span className="note">{t('spike')}</span>
      </p>
      {/* Standard 1: a generic model must never read as a real vehicle. The badge
          comes from the licence record (see lib/asset-approval.ts), not from a
          constant, so it disappears only when the asset is approved for production. */}
      {placeholders.length > 0 && (
        <p data-placeholder-assets={placeholders.map((a) => a.id).join(' ')}>
          <strong data-placeholder="true" dir="ltr">
            {t('placeholder')}
          </strong>{' '}
          <span className="note">{t('placeholderNote')}</span>
        </p>
      )}
      {/* Standard 3: rendered only when the page is given a model id, because a row of
          camera buttons with no model behind it cannot do anything. The id is read in
          the browser (StudioPresetsFromParams) so this page has no dynamic input and
          prerenders: a prerendered page keeps its metadata in <head>, while a
          dynamically rendered one streams it into <body> where Lighthouse's
          meta-description audit does not see it. */}
      <StudioPresetsFromParams
        labels={{
          title: t('presets.title'),
          interior: t('presets.interior'),
          exterior: t('presets.exterior'),
          none: t('presets.none'),
          loading: t('presets.loading'),
          codes: t.raw('presets.codes') as Record<string, string>,
        }}
      />
      {/* Option A: at rest this is a poster still and one control. The viewer and its
          three.js chunk are fetched only when the visitor asks for them. */}
      <StudioLaunch
        labels={{
          cta: t('launch.cta'),
          hint: t('launch.hint'),
          posterAlt: t('launch.posterAlt'),
          back: t('launch.back'),
          viewerLabel: t('launch.viewerLabel'),
          webglFallback: t('webglUnavailable'),
        }}
        viewerLabels={{
          model: t('model'),
          lod: t('lod'),
          coupe: t('coupe'),
          suv: t('suv'),
          testSport: t('testSport'),
          testSuv: t('testSuv'),
          loading: t('loading'),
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
          loadFailed: t('loadFailed'),
          envFailed: t('envFailed'),
          noInterior: t('presets.noInterior'),
          webglUnavailable: t('webglUnavailable'),
          contextLost: t('contextLost'),
          presetCodes: t.raw('presets.codes') as Record<string, string>,
          storedPresets: false,
          viewerLabel: t('launch.viewerLabel'),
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
    </PageShell>
  );
}
