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

/* The four cards under the stage. Each one names something the page really does: the
   viewer draws a model, it has a quality/LOD control for weaker devices, the models are
   checked against their licence records, and the canvas resizes to the screen. */
const featureIcons: Record<string, string> = {
  threeD: 'M12 2.5 3.5 7v10L12 21.5 20.5 17V7zM3.5 7 12 11.5 20.5 7M12 11.5v10',
  performance: 'M12 21a9 9 0 1 0-9-9M12 12l5.5-3.5M4 12h3M12 4v3',
  quality: 'M12 3l7 3v6c0 4.2-3 7.3-7 9-4-1.7-7-4.8-7-9V6zM9 12l2 2 4-4',
  devices: 'M3 5.5h13v9H3zM17 9.5h4v9h-4zM6 18.5h6',
};

function FeatureIcon({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="26"
      height="26"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={featureIcons[name]} />
    </svg>
  );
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
  const features = [
    { key: 'threeD', label: t('features.threeD') },
    { key: 'performance', label: t('features.performance') },
    { key: 'quality', label: t('features.quality') },
    { key: 'devices', label: t('features.devices') },
  ];
  return (
    <PageShell>
      <section className="std-hero">
        <h1>{t('title')}</h1>
        <p className="std-sub">{t('hero.subtitle')}</p>
        {/* Option A: at rest this is a poster still and one control. The viewer and its
            three.js chunk are fetched only when the visitor asks for them. */}
        <StudioLaunch
          variant="studio"
          labels={{
            cta: t('hero.start'),
            more: t('hero.more'),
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
            webglUnavailable: t('webglUnavailable'),
            contextLost: t('contextLost'),
            presetCodes: t.raw('presets.codes') as Record<string, string>,
            storedPresets: false,
            viewerLabel: t('launch.viewerLabel'),
          }}
        />
        {/* Standard 1: a generic model must never read as a real vehicle. The badge
            comes from the licence record (see lib/asset-approval.ts), not from a
            constant, so it disappears only when the asset is approved for production. */}
        {placeholders.length > 0 && (
          <p className="std-note" data-placeholder-assets={placeholders.map((a) => a.id).join(' ')}>
            <strong data-placeholder="true" dir="ltr">
              {t('placeholder')}
            </strong>{' '}
            {t('placeholderNote')}
          </p>
        )}
        <p className="std-note">{t('spike')}</p>
      </section>

      {/* Standard 3: rendered only when the page is given a model id, because a row of
          camera buttons with no model behind it cannot do anything. The id is read in
          the browser (StudioPresetsFromParams) so this page has no dynamic input and
          prerenders: a prerendered page keeps its metadata in <head>, while a
          dynamically rendered one streams it into <body> where Lighthouse's
          meta-description audit does not see it. */}
      <div className="cv-auto">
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
      </div>

      <ul className="std-features cv-auto">
        {features.map((f) => (
          <li key={f.key} className="std-feature">
            <FeatureIcon name={f.key} />
            <span>{f.label}</span>
          </li>
        ))}
      </ul>

      <section className="std-credits" id="studio-credits">
        <h2>{t('credits')}</h2>
        <p className="std-credits-note">{t('creditsNote')}</p>
        {/* The attribution text carries long licence URLs. Without this they push the
            page wider than a phone, and the studio scrolls sideways on mobile. */}
        <ul className="credits">
          {licenses.assets.map((a) => (
            <li key={a.id} dir="ltr">
              {a.attributionText}
            </li>
          ))}
        </ul>
      </section>
    </PageShell>
  );
}
