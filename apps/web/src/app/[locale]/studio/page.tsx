import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import licenses from '../../../../../../docs/licenses/3d-models.json';
import { isApprovedForProduction } from '@/lib/asset-approval';

import StudioPresetsFromParams from '@/components/StudioPresetsFromParams';
import StudioShell, { StudioSwitchSlot } from '@/components/StudioShell';
import DesignProvider from '@/components/studio/DesignProvider';
import SaveDesignButton, { type SaveDesignLabels } from '@/components/studio/SaveDesignButton';
import StageTools, { type StageToolsLabels } from '@/components/studio/StageTools';
import StudioControls, { type StudioControlsLabels } from '@/components/studio/StudioControls';
import StudioStage, { type StudioStageLabels } from '@/components/studio/StudioStage';
import modelsData from '@/data/3d/models.json';
import type { Model3D, WheelAsset } from '@/lib/3d/config';
import Link from 'next/link';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'studio' });
  /* The studio is experimental and stays out of the index until it passes the
     owner's launch conditions (licensed 3D assets, fitment rules, E2E in both
     locales, visual review, owner sign-off). */
  return { description: t('description'), robots: { index: false, follow: false } };
}

/* Every mark on the studio screen is drawn here from one 24x24 grid: the
   reference uses a small icon on nearly every row (the toolbar, the tabs, the
   modification list, the two action buttons, the view bar), and a text bullet or
   a typographic arrow in their place is the difference the owner sees. One
   component, one stroke weight, so the set stays consistent. */
const ICONS: Record<string, ReactNode> = {
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  pan: (
    <>
      <path d="M12 3v18M3 12h18" />
      <path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
    </>
  ),
  rotate: (
    <>
      <path d="M20 12a8 8 0 1 1-2.6-5.9" />
      <path d="M20 4v5h-5" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 2.5 15.4 0 18M12 3c-2.5 2.6-2.5 15.4 0 18" />
    </>
  ),
  bell: (
    <>
      <path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5H4.5S6 13 6 9Z" />
      <path d="M10 18a2 2 0 0 0 4 0" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m16.2 16.2 4.3 4.3" />
    </>
  ),
  doc: (
    <>
      <path d="M6 4h8l4 4v12H6z" />
      <path d="M14 4v4h4M9 12h6M9 16h4" />
    </>
  ),
  paint: <path d="M12 3c3.6 4.4 5.5 7 5.5 9.4a5.5 5.5 0 0 1-11 0C6.5 10 8.4 7.4 12 3Z" />,
  wheel: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M12 3.5v5.9M4.6 16.3l5-2.9M19.4 16.3l-5-2.9" />
    </>
  ),
  aero: (
    <>
      <path d="M5 20V4" />
      <path d="M5 5h13l-3 4 3 4H5" />
    </>
  ),
  bulb: (
    <>
      <path d="M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3Z" />
      <path d="M9.5 19h5M10.5 21.5h3" />
    </>
  ),
  seat: (
    <>
      <path d="M7 3v9h8V5.5A2.5 2.5 0 0 0 12.5 3Z" />
      <path d="M5 12h11a2 2 0 0 1 2 2v7M5 21h4" />
    </>
  ),
  house: (
    <>
      <path d="M4 11 12 4l8 7v9H4z" />
      <path d="M10 20v-6h4v6" />
    </>
  ),
  wrench: (
    <>
      <path d="M15.5 3a5 5 0 0 0-4.3 7.6L3 18.8 5.2 21l8.2-8.2A5 5 0 0 0 21 8.5l-3 3-3.5-3.5 3-3A5 5 0 0 0 15.5 3Z" />
    </>
  ),
  car: (
    <>
      <path d="M4 14h16M6 14v-2.6L8 8h8l2 3.4V14" />
      <path d="M7.5 17.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM16.5 17.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
    </>
  ),
  steer: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2.4" />
      <path d="M12 14.4V20M9.8 11.2 4.2 9.4M14.2 11.2l5.6-1.8" />
    </>
  ),
  gauge: (
    <>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="m12 13 4-4" />
    </>
  ),
  top: (
    <>
      <rect x="4" y="6" width="16" height="12" rx="3" />
      <path d="M8 10h8M8 14h8" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5z" />
      <path d="m3 13 9 5 9-5" />
    </>
  ),
  'chevron-up': <path d="m6 15 6-6 6 6" />,
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  check: <path d="m5 12 4.5 4.5L19 7" />,
};

function Icon({
  name,
  size = 16,
  className = '',
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={`ico studio-ico ${className}`.trim()}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}

export default async function Studio({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('studio');
  const demo = await getTranslations('studioDemo');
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
  const viewIcons = ['car', 'steer', 'car', 'car', 'top', 'seat', 'layers'];
  const modIcons = ['paint', 'wheel', 'aero', 'bulb', 'seat'];

  /* WP7: the studio's live half. models.json is the only list of models the studio can
     load, and every entry carries its licence; the viewer, the panel and the saved design
     all read the one DesignConfig this provider holds. */
  const s3 = await getTranslations('studio3d');
  const studioModels = modelsData.models as unknown as Model3D[];
  const studioWheels = modelsData.wheels as unknown as WheelAsset[];
  const studioStageLabels: StudioStageLabels = {
    cta: s3('stage.cta'),
    hint: s3('stage.hint'),
    posterAlt: s3('stage.posterAlt'),
    back: s3('stage.back'),
    modelLabel: s3('stage.modelLabel'),
    models: s3.raw('stage.models') as Record<string, string>,
    viewerLabel: s3('stage.viewerLabel'),
    loading: s3('stage.loading'),
    loadFailed: s3('stage.loadFailed'),
    webglUnavailable: s3('stage.webglUnavailable'),
    canvasHint: s3('stage.canvasHint'),
    internalNote: s3('internalModel'),
  };
  const studioControlsLabels: StudioControlsLabels = {
    tabs: s3.raw('controls.tabs') as StudioControlsLabels['tabs'],
    view: s3.raw('controls.view') as StudioControlsLabels['view'],
    paint: s3.raw('controls.paint') as StudioControlsLabels['paint'],
    wheels: s3.raw('controls.wheels') as StudioControlsLabels['wheels'],
    spoiler: s3.raw('controls.spoiler') as StudioControlsLabels['spoiler'],
    bodyKit: s3.raw('controls.bodyKit') as StudioControlsLabels['bodyKit'],
    interior: s3.raw('controls.interior') as StudioControlsLabels['interior'],
    partsNote: s3('controls.partsNote'),
    featureNote: s3('controls.featureNote'),
  };
  const saveLabels: SaveDesignLabels = {
    label: s3('save.label'),
    saved: s3('save.saved'),
    failed: s3('save.failed'),
    reset: s3('save.reset'),
    localNote: s3('save.localNote'),
    restoreNote: s3('save.restoreNote'),
  };
  const stageToolsLabels: StageToolsLabels = {
    group: s3('tools.group'),
    zoomIn: s3('tools.zoomIn'),
    zoomOut: s3('tools.zoomOut'),
    pan: s3('tools.pan'),
    rotate: s3('tools.rotate'),
    fullscreen: s3('tools.fullscreen'),
  };
  return (
    <>
      {/* Design page 7 is a full application screen, not a page of the marketing
          site: its own bar, three columns, the stage in the middle. The site's
          header and footer are hidden on this route by the rule under the shell
          styles, so nothing of the shop front shows through. */}
      <div className="studio-dark">
        <div className="studio-shell">
          {/* The stage is the page; the build panel and the customisation studio
              park off it and open over it (see StudioShell). */}
          <DesignProvider models={studioModels} wheels={studioWheels}>
            <StudioShell>
              {/* Left column: the build, what it did to the car, and what it costs. */}
              <div className="studio-col-stack">
                <aside className="studio-col studio-col-head" aria-label={demo('buildLabel')}>
                  <p className="studio-build-name">
                    <b>{demo('buildLabel')}:</b> {demo('buildName')}
                  </p>
                  <p className="studio-build-draft">
                    <Icon name="doc" size={14} />
                    {demo('draft')}
                  </p>
                </aside>
                <aside className="studio-col studio-col-left">
                  <h2 className="studio-col-title">{demo('perfTitle')}</h2>
                  <ul className="studio-metrics">
                    {(
                      demo.raw('metrics') as {
                        label: string;
                        value: string;
                        note: string;
                        pct: number;
                      }[]
                    ).map((m) => (
                      <li key={m.label}>
                        <p className="studio-metric-line">
                          <span>{m.label}:</span>
                          <b dir="ltr">{m.value}</b>
                        </p>
                        <span className="studio-track" aria-hidden="true">
                          <span style={{ width: `${m.pct}%` }} />
                        </span>
                        {m.note ? <span className="studio-metric-note">{m.note}</span> : null}
                      </li>
                    ))}
                  </ul>

                  <h2 className="studio-col-title">{demo('modsTitle')}</h2>
                  <ul className="studio-mods">
                    {(demo.raw('mods') as string[]).map((m, i) => (
                      <li key={m}>
                        <Icon name={modIcons[i] ?? 'paint'} size={15} className="studio-mod-ico" />
                        {m}
                      </li>
                    ))}
                  </ul>

                  <h2 className="studio-col-title">{demo('costTitle')}</h2>
                  <dl className="studio-cost">
                    {(demo.raw('costRows') as { label: string; value: string }[]).map((r) => (
                      <div key={r.label}>
                        <dt>{r.label}</dt>
                        <dd dir="ltr">{r.value}</dd>
                      </div>
                    ))}
                    <div className="studio-cost-total">
                      <dt>{demo('costTotal')}</dt>
                      <dd dir="ltr">{demo('costTotalValue')}</dd>
                    </div>
                  </dl>
                  {/* WP7: a real save. It says where the design goes (this browser); the
                    account garage arrives with the designs_3d table in WP4/M8. */}
                  <SaveDesignButton labels={saveLabels} />
                  <Link className="studio-btn studio-btn-cyan" href={`/${locale}/workshops`}>
                    <Icon name="wrench" size={16} />
                    {demo('findWorkshop')}
                  </Link>
                </aside>
              </div>

              {/* The stage: the chip and the toolbar over a full-bleed render, the
                view bar floating on the bottom of the image. The reference draws
                no panel around the stage - the room the car stands in runs to the
                edges of the column - so nothing here has a border or a card. */}
              <div className="studio-stage">
                <div className="studio-stage-top">
                  <Link className="studio-back" href={`/${locale}/cars`}>
                    {t('stage.back')}
                  </Link>
                  <span className="studio-chip">
                    {demo('modelName')} · {demo('configurator')}
                  </span>
                  <StudioSwitchSlot
                    labels={{
                      group: demo('panelsGroup'),
                      build: demo('panelBuild'),
                      customize: demo('panelCustomize'),
                      close: demo('panelClose'),
                    }}
                  />
                  <StageTools labels={stageToolsLabels} />
                </div>

                {/* WP7: the stage is the live viewer behind its launch control. The note
                  at the top of the stage says in both languages that what is on it is an
                  internal test model, not a catalogue car. */}
                <StudioStage labels={studioStageLabels} />
                <div className="studio-stage-foot">
                    <ul className="studio-viewbar">
                    {(demo.raw('views') as string[]).map((v, i) => (
                      <li key={v} className={i === 1 ? 'on' : ''}>
                        <Icon name={viewIcons[i] ?? 'car'} size={15} />
                        {v}
                      </li>
                    ))}
                  </ul>
                </div>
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

              {/* Right column: the customisation panel. Every control in it is wired to
                the stage above; the panel used to be a drawing of one. */}
              <aside className="studio-col studio-col-right" aria-label={demo('customTitle')}>
                <h2 className="studio-col-title studio-col-title-caps">{demo('customTitle')}</h2>
                <div className="studio-scroll">
                  <StudioControls labels={studioControlsLabels} />
                </div>
              </aside>
            </StudioShell>
          </DesignProvider>

          <div className="studio-foot">
            <p className="studio-example-note">{demo('exampleNote')}</p>

            {placeholders.length > 0 && (
              <p
                className="studio-placeholder"
                data-placeholder-assets={placeholders.map((a) => a.id).join(' ')}
              >
                <strong data-placeholder="true" dir="ltr">
                  {t('placeholder')}
                </strong>{' '}
                <span>{t('placeholderNote')}</span>
              </p>
            )}

            <details className="studio-credits">
              <summary>{t('credits')}</summary>
              <ul className="credits">
                {licenses.assets.map((a) => (
                  <li key={a.id} dir="ltr">
                    {a.attributionText}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </div>
      </div>
    </>
  );
}
