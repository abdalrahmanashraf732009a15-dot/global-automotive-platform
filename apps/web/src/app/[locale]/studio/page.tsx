import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import licenses from '../../../../../../docs/licenses/3d-models.json';
import { isApprovedForProduction } from '@/lib/asset-approval';
import { catalogueCard, catalogueCards, studioModelIds } from '@/lib/catalogue';

import { ASSET_STUDIO_STAGE, ASSET_STUDIO_WHEELS, isDisplayed } from '@/lib/image-display';
import { displayState } from '@/lib/image-display-db';
import StudioPresetsFromParams from '@/components/StudioPresetsFromParams';
import StudioShell, { StudioSwitchSlot } from '@/components/StudioShell';
import StudioStage from '@/components/StudioStage';
import { StageFullscreen } from '@/components/StageFullscreen';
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
  return {
    description: t('description'),
    robots: { index: false, follow: false },
    /* A subpage answers for itself: without this the page inherited the locale
       root's canonical (`/ar`), so every studio URL declared itself a duplicate
       of the home page. The hreflang pair travels with the canonical for the
       same reason. */
    alternates: {
      canonical: `/${locale}/studio`,
      languages: { ar: '/ar/studio', en: '/en/studio' },
    },
  };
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

export default async function Studio({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ model?: string }>;
}) {
  const { locale } = await params;
  const { model: requestedModel } = await searchParams;
  setRequestLocale(locale);
  /* `?model=<id>` is a catalogue card's link: the page opens the viewer on that car.
     The id is resolved against the published catalogue on the server, so the chip, the
     still and the viewer all name the same model, and an id the catalogue does not
     publish is said out loud instead of quietly falling back to the demo coupe
     (order 097, section 11). */
  const requested = catalogueCard(requestedModel);
  const models = catalogueCards().map((c) => ({ id: c.id, name: c.name }));
  /* The stage render and the wheel thumbnails are PROJECT-GENERATED pictures and
     are displayed on the owner's decision of 2026-12-14. The state is read from
     the database (order 027); the stage keeps its room and the wheel cards keep
     their names whether or not the pictures are shown. No figure is printed: the
     studio shows no amount (order 060 WP56). */
  const display = await displayState();
  const stageShown = isDisplayed(display, ASSET_STUDIO_STAGE);
  const wheelsShown = isDisplayed(display, ASSET_STUDIO_WHEELS);
  const t = await getTranslations('studio');
  const demo = await getTranslations('studioDemo');
  /* The badge is data-driven: it stays on for every asset whose licence record does
     not say it is approved for production, which is every asset today. It is not a
     lock anyone can forget to remove - approving the asset in docs/licenses/3d-models.json
     is what turns it off. */
  const assets = (licenses as { assets: { id: string; type?: string; approvalStatus?: string }[] })
    .assets;
  /* Only the 3D models decide the badge: the badge says the model is not a catalogue
     vehicle, and the font and environment records in the same file are not vehicles.
     It counts only the assets that still ship (the register also keeps records for the
     models the owner had removed, and those are not on the stage), and it is not shown
     at all when the stage is showing a published catalogue car. */
  const shipped = new Set(studioModelIds().map((id) => id.replace(/[^a-z0-9]/gi, '')));
  const placeholderNames: Record<string, string> = {
    coupe: t('coupe'),
    suv: t('suv'),
    testsport001: t('testSport'),
    testsuv001: t('testSuv'),
  };
  const placeholders = requested
    ? []
    : assets.filter(
        (a) =>
          a.type === '3d-model' &&
          !isApprovedForProduction(a.approvalStatus) &&
          shipped.has(a.id.replace(/[^a-z0-9]/gi, '')),
      );
  const tabIcons = ['car', 'wheel', 'aero', 'seat', 'gauge'];
  const viewIcons = ['car', 'steer', 'car', 'car', 'top', 'seat', 'layers'];
  const modIcons = ['paint', 'wheel', 'aero', 'bulb', 'seat'];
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
          <StudioShell>
            {/* Left column: the build and what it did to the car. */}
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

                <span
                  className="studio-btn studio-btn-solid"
                  aria-disabled="true"
                  title={t('build.save')}
                >
                  <Icon name="house" size={16} />
                  {demo('saveBuild')}
                </span>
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
                {/* The chip names the car on the stage. On a catalogue link that is the
                    model the visitor asked for, with its years; the demo's fixed
                    "Aero-GT EV" belongs to the demo screen and to nothing else. */}
                <span className="studio-chip" data-model-chip={requested?.id ?? undefined}>
                  {requested
                    ? `${requested.name}${requested.years ? ` ${requested.years}` : ''}`
                    : demo('modelName')}{' '}
                  {/* The label is the first thing to go on a phone: the car's name is
                      what the chip is for, and with both the strip grew to five rows and
                      the stage's own message showed through under the controls. */}
                  <span className="studio-chip-label">· {demo('configurator')}</span>
                </span>
                <StudioSwitchSlot
                  labels={{
                    group: demo('panelsGroup'),
                    build: demo('panelBuild'),
                    customize: demo('panelCustomize'),
                    close: demo('panelClose'),
                  }}
                />
                <div className="studio-tools">
                  <span className="studio-zoom">
                    <button type="button" className="studio-tool" aria-label={t('stage.zoomIn')}>
                      <Icon name="plus" size={16} />
                    </button>
                    <button type="button" className="studio-tool" aria-label={t('stage.zoomOut')}>
                      <Icon name="minus" size={16} />
                    </button>
                  </span>
                  <button
                    type="button"
                    className="studio-tool studio-tool-single"
                    aria-label={t('stage.pan')}
                  >
                    <Icon name="pan" size={16} />
                  </button>
                  <button
                    type="button"
                    className="studio-tool studio-tool-single"
                    aria-label={t('stage.rotate')}
                  >
                    <Icon name="rotate" size={16} />
                  </button>
                  <span className="studio-modes" aria-hidden="true">
                    {(demo.raw('modes') as string[]).map((m, i) => (
                      <span key={m} className={i === 0 ? 'on' : ''}>
                        {m}
                      </span>
                    ))}
                  </span>
                  <StageFullscreen label={t('stage.fullscreen')} />
                </div>
              </div>

              {/* The stage's own room: the licensed test model rendered offline with
                  the build's matte blue paint on the lit platform, so the car, the
                  ring and the floor are one image and nothing can drift apart. */}
              <div className="studio-hero">
                {/* This is the largest thing in the first paint on this page: the
                    LCP element Lighthouse measures on /ar/studio and /en/studio.
                    It carried no priority hint at all, so the browser discovered
                    it late in a document whose head is still resolving
                    stylesheets. Eager and high, the same as every other picture
                    the visitor sees first.
                    StudioStage draws this still, and swaps in the live viewer only
                    when the URL asks for it (?viewer=1): the leak test drives the
                    viewer there, and the design's stage is what every visitor gets. */}
                {requestedModel && !requested ? (
                  /* An id the published catalogue does not contain. Saying so is the
                     point: the stage used to fall back to the demo still and the chip
                     kept saying "Aero-GT EV", which reads as if the car had loaded. */
                  <div className="studio-stage-unknown" role="status" data-model-unknown="1">
                    <p>{t('modelUnknown')}</p>
                    <p className="note" dir="ltr">
                      {requestedModel}
                    </p>
                    <Link className="studio-btn studio-btn-cyan" href={`/${locale}/catalogue-3d`}>
                      {t('modelUnknownBack')}
                    </Link>
                  </div>
                ) : (
                  <StudioStage
                    labels={{
                      model: t('model'),
                      lod: t('lod'),
                      coupe: t('coupe'),
                      suv: t('suv'),
                      testSport: t('testSport'),
                      testSuv: t('testSuv'),
                      loading: t('loading'),
                      loadFailed: t('loadFailed'),
                      envFailed: t('envFailed'),
                      noInterior: t('presets.noInterior'),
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
                      loadingStage: t('loadingStage'),
                      detail: t('detail'),
                      retry: t('retry'),
                    }}
                    model={requested?.id}
                    models={models}
                    autoOpen={Boolean(requested)}
                    poster={requested?.render ?? null}
                    still={
                      requested?.render ? (
                        /* The requested car's own render, not the demo still: while its
                         file travels, the stage shows the car that was clicked. */
                        <img
                          src={requested.render}
                          alt={`${requested.name}${requested.years ? ` ${requested.years}` : ''}`}
                          width={840}
                          height={525}
                          loading="eager"
                          fetchPriority="high"
                          decoding="async"
                        />
                      ) : stageShown ? (
                        <img
                          src="/models/stage-hero-840.webp"
                          alt={t('launch.posterAlt')}
                          width={840}
                          height={630}
                          loading="eager"
                          fetchPriority="high"
                          decoding="async"
                        />
                      ) : (
                        /* Nothing to draw: the stage picture is shown on the owner's
                         decision and the display state fails closed, so a build with no
                         record of it gets an empty room. Saying that is the difference
                         between a stage that is empty and a stage that is broken. */
                        <div className="studio-stage-empty" role="status" data-stage-empty="1">
                          {t('stageEmpty')}
                        </div>
                      )
                    }
                  />
                )}
              </div>
              <div className="studio-stage-foot">
                <p className="studio-stage-note">{demo('stageNote')}</p>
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

            {/* Right column: the customisation studio. The heading and the tabs stay
                put and the options below them scroll, the way the reference has it. */}
            <aside className="studio-col studio-col-right" aria-label={demo('customTitle')}>
              <h2 className="studio-col-title studio-col-title-caps">{demo('customTitle')}</h2>
              <ul className="studio-tabs">
                {(demo.raw('tabs') as string[]).map((tab, i) => (
                  <li key={tab} className={i === 0 ? 'on' : ''}>
                    <Icon name={tabIcons[i] ?? 'car'} size={19} />
                    {tab}
                  </li>
                ))}
              </ul>

              <div className="studio-scroll">
                <h3 className="studio-sub">{demo('paintTitle')}</h3>
                <ul className="studio-finishes">
                  {(demo.raw('finishes') as string[]).map((f, i) => (
                    <li key={f} className={i === 0 ? 'on' : ''}>
                      {f}
                    </li>
                  ))}
                </ul>
                <ul className="studio-swatches">
                  {(demo.raw('colours') as { name: string; tone: string }[]).map((c, i) => (
                    <li key={c.name} className={i === 0 ? 'on' : ''}>
                      <span className={`studio-swatch tone-${c.tone}`} aria-hidden="true" />
                      <span>{c.name}</span>
                    </li>
                  ))}
                </ul>

                <h3 className="studio-sub studio-sub-rule">{demo('wheelsTitle')}</h3>
                <ul className="studio-wheels">
                  {(
                    demo.raw('wheels') as {
                      name: string;
                      material: string;
                      image: string;
                      on: boolean;
                    }[]
                  ).map((w) => (
                    <li key={w.name} className={w.on ? 'on' : ''}>
                      {wheelsShown ? (
                        <img
                          className="studio-wheel"
                          src={`/studio/${w.image}`}
                          alt=""
                          width={96}
                          height={96}
                        />
                      ) : null}
                      <b>{w.name}</b>
                      <span>{w.material}</span>
                    </li>
                  ))}
                </ul>

                <h3 className="studio-sub studio-sub-rule">
                  {demo('aeroTitle')}
                  <Icon name="chevron-up" size={16} className="studio-sub-chevron" />
                </h3>
                <ul className="studio-checks">
                  {(demo.raw('aero') as { name: string; on: boolean }[]).map((a) => (
                    <li key={a.name}>
                      <span className={`studio-check${a.on ? ' on' : ''}`} aria-hidden="true">
                        {a.on ? <Icon name="check" size={11} /> : null}
                      </span>
                      <span>{a.name}</span>
                    </li>
                  ))}
                </ul>

                <h3 className="studio-sub studio-sub-rule">
                  {demo('caliperTitle')}
                  <Icon name="chevron-down" size={16} className="studio-sub-chevron" />
                </h3>
                <ul className="studio-swatches studio-swatches-inline">
                  {(demo.raw('calipers') as { name: string; tone: string }[]).map((c, i) => (
                    <li key={c.name} className={i === 0 ? 'on' : ''}>
                      <span className={`studio-swatch tone-${c.tone}`} aria-hidden="true" />
                      <span>{c.name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </StudioShell>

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
                <span>{t('placeholderNote')}</span>{' '}
                {/* Which assets the badge is about, named as the viewer names them. It
                    used to print raw register ids, including three models that no longer
                    ship, so the note described a stage that was not on screen. */}
                <span className="studio-placeholder-assets">
                  {placeholders
                    .map(
                      (a) =>
                        placeholderNames[a.id.replace(/[^a-z0-9]/gi, '').toLowerCase()] ?? a.id,
                    )
                    .join(' · ')}
                </span>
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
