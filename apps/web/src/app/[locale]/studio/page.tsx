import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import licenses from '../../../../../../docs/licenses/3d-models.json';
import { isApprovedForProduction } from '@/lib/asset-approval';

import StudioPresetsFromParams from '@/components/StudioPresetsFromParams';
import StudioLaunch from '@/components/StudioLaunch';
import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';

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
  return (
    <>
      {/* Design page 7 is a full application screen, not a page of the marketing
          site: its own bar, three columns, the stage in the middle. The site's
          header and footer are hidden on this route by the rule under the shell
          styles, so nothing of the shop front shows through. */}
      <div className="studio-dark">
        <div className="studio-shell">
          <div className="studio-bar">
            <a className="studio-bar-brand" href={`/${locale}`}>
              <BrandMark />
            </a>
            <nav className="studio-bar-nav" aria-label={t('appbar.nav')}>
              {[
                ['', t('appbar.home'), true],
                ['/cars', t('appbar.explore')],
                ['/cars/compare', t('appbar.compare')],
                ['/garage', t('appbar.garage')],
                ['/studio', t('appbar.customization')],
                ['/workshops', t('appbar.workshops')],
                ['/dealers', t('appbar.dealers')],
              ].map(([href, label, exact]) => (
                <a
                  key={label as string}
                  href={`/${locale}${href as string}`}
                  aria-current={exact ? 'page' : undefined}
                >
                  {label as string}
                </a>
              ))}
            </nav>
            <div className="studio-bar-tools">
              <span className="studio-avatar" aria-hidden="true" />
              <span className="studio-bar-icon" aria-hidden="true">
                <svg
                  className="ico"
                  viewBox="0 0 24 24"
                  width={18}
                  height={18}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                >
                  <path
                    d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5H4.5S6 13 6 9Z"
                    strokeLinejoin="round"
                  />
                  <path d="M10 18a2 2 0 0 0 4 0" strokeLinecap="round" />
                </svg>
              </span>
              <a
                className="studio-bar-icon"
                href={`/${locale}/cars`}
                aria-label={t('appbar.search')}
              >
                <svg
                  className="ico"
                  viewBox="0 0 24 24"
                  width={18}
                  height={18}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m16.2 16.2 4.3 4.3" strokeLinecap="round" />
                </svg>
              </a>
              <span className="studio-bar-lang">{t('appbar.lang')}</span>
              <Link className="studio-btn studio-btn-solid" href={`/${locale}/studio`}>
                {t('appbar.newProject')}
              </Link>
            </div>
          </div>

          <div className="studio-app">
            {/* Left column: the build, what it did to the car, and what it costs. */}
            <div className="studio-col-stack">
              <aside className="studio-col studio-col-head" aria-label={demo('buildLabel')}>
                <p className="studio-build-name">
                  <b>{demo('buildLabel')}:</b> {demo('buildName')}
                </p>
                <p className="studio-build-draft">{demo('draft')}</p>
              </aside>
              <aside className="studio-col studio-col-left">
                <h2 className="studio-col-title">
                  {demo('perfTitle')} <em className="studio-example">{demo('example')}</em>
                </h2>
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
                      <p className="studio-metric-head">
                        <span>{m.label}</span>
                        <b dir="ltr">{m.value}</b>
                      </p>
                      <span className="studio-track" aria-hidden="true">
                        <span style={{ width: `${m.pct}%` }} />
                      </span>
                      <span className="studio-metric-note">{m.note}</span>
                    </li>
                  ))}
                </ul>

                <h2 className="studio-col-title">{demo('modsTitle')}</h2>
                <ul className="studio-mods">
                  {(demo.raw('mods') as string[]).map((m) => (
                    <li key={m}>
                      <span className="studio-mod-dot" aria-hidden="true" />
                      {m}
                    </li>
                  ))}
                </ul>

                <h2 className="studio-col-title">
                  {demo('costTitle')} <em className="studio-example">{demo('example')}</em>
                </h2>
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
                <span className="studio-btn" aria-disabled="true" title={t('build.save')}>
                  {demo('saveBuild')}
                </span>
                <Link className="studio-btn studio-btn-ghost" href={`/${locale}/workshops`}>
                  {demo('findWorkshop')}
                </Link>
              </aside>
            </div>

            {/* The stage: the chip, the toolbar, the viewer and the view bar. */}
            <div className="studio-stage">
              <div className="studio-stage-top">
                <span className="studio-chip">
                  {demo('buildName')} · {demo('configurator')}
                </span>
                <div className="studio-tools">
                  <span className="studio-tool" aria-hidden="true">
                    +
                  </span>
                  <span className="studio-tool" aria-hidden="true">
                    −
                  </span>
                  <span className="studio-modes" aria-hidden="true">
                    {(demo.raw('modes') as string[]).map((m, i) => (
                      <span key={m} className={i === 0 ? 'on' : ''}>
                        {m}
                      </span>
                    ))}
                  </span>
                  <span className="studio-tool" aria-hidden="true">
                    ⤢
                  </span>
                </div>
              </div>

              {/* The stage's own room: the licensed test model rendered offline with
                  the build's matte blue paint on the lit platform, so the car, the
                  ring and the floor are one image and nothing can drift apart. */}
              <div className="studio-hero">
                <img
                  src="/models/stage-hero.webp"
                  alt={t('launch.posterAlt')}
                  width={2000}
                  height={1100}
                />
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
              <ul className="studio-viewbar">
                {(demo.raw('views') as string[]).map((v, i) => (
                  <li key={v} className={i === 1 ? 'on' : ''}>
                    {v}
                  </li>
                ))}
              </ul>
              <div className="studio-launch">
                {/* Option A: at rest this is a poster still and one control. */}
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
                  }}
                />
              </div>

              <p className="studio-stage-note">{demo('stageNote')}</p>
            </div>

            {/* Right column: the customisation studio. */}
            <aside className="studio-col studio-col-right" aria-label={demo('customTitle')}>
              <h2 className="studio-col-title">
                {demo('customTitle')} <em className="studio-example">{demo('example')}</em>
              </h2>
              <ul className="studio-tabs">
                {(demo.raw('tabs') as string[]).map((tab, i) => (
                  <li key={tab} className={i === 0 ? 'on' : ''}>
                    {tab}
                  </li>
                ))}
              </ul>

              <h3 className="studio-sub">{demo('paintTitle')}</h3>
              <ul className="studio-finishes">
                {(demo.raw('finishes') as string[]).map((f, i) => (
                  <li key={f} className={i === 0 ? 'on' : ''}>
                    {f}
                  </li>
                ))}
              </ul>
              <ul className="studio-swatches">
                {(demo.raw('colours') as { name: string; tone: string }[]).map((c) => (
                  <li key={c.name}>
                    <span className={`studio-swatch tone-${c.tone}`} aria-hidden="true" />
                    <span>{c.name}</span>
                  </li>
                ))}
              </ul>

              <h3 className="studio-sub">{demo('wheelsTitle')}</h3>
              <ul className="studio-wheels">
                {(
                  demo.raw('wheels') as {
                    name: string;
                    material: string;
                    price: string;
                    tone: string;
                    on: boolean;
                  }[]
                ).map((w, wi) => (
                  <li key={w.name} className={w.on ? 'on' : ''}>
                    {/* Each card draws its own wheel: the spoke count is what tells
                        the three designs apart, so the card is not an empty circle. */}
                    <svg
                      className="studio-wheel"
                      viewBox="0 0 48 48"
                      width={44}
                      height={44}
                      aria-hidden="true"
                      focusable="false"
                    >
                      <circle
                        cx="24"
                        cy="24"
                        r="21"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                      />
                      <circle
                        cx="24"
                        cy="24"
                        r="15"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.2"
                        opacity="0.55"
                      />
                      {Array.from({ length: [5, 10, 7][wi] ?? 6 }).map((_, i, arr) => {
                        const a = (i / arr.length) * Math.PI * 2;
                        return (
                          <line
                            key={i}
                            x1={24 + Math.cos(a) * 4.5}
                            y1={24 + Math.sin(a) * 4.5}
                            x2={24 + Math.cos(a) * 15}
                            y2={24 + Math.sin(a) * 15}
                            stroke="currentColor"
                            strokeWidth={wi === 1 ? 1.1 : 2}
                            strokeLinecap="round"
                          />
                        );
                      })}
                      <circle cx="24" cy="24" r="4" fill="currentColor" />
                    </svg>
                    <b>{w.name}</b>
                    <span>{w.material}</span>
                    <span dir="ltr">{w.price}</span>
                  </li>
                ))}
              </ul>

              <h3 className="studio-sub">{demo('aeroTitle')}</h3>
              <ul className="studio-checks">
                {(demo.raw('aero') as { name: string; price: string; on: boolean }[]).map((a) => (
                  <li key={a.name}>
                    <span className={`studio-check${a.on ? ' on' : ''}`} aria-hidden="true">
                      {a.on ? '✓' : ''}
                    </span>
                    <span>{a.name}</span>
                    <span dir="ltr">{a.price}</span>
                  </li>
                ))}
              </ul>

              <h3 className="studio-sub">{demo('caliperTitle')}</h3>
              <ul className="studio-swatches studio-swatches-inline">
                {(demo.raw('calipers') as { name: string; tone: string }[]).map((c) => (
                  <li key={c.name}>
                    <span className={`studio-swatch tone-${c.tone}`} aria-hidden="true" />
                    <span>{c.name}</span>
                  </li>
                ))}
              </ul>
            </aside>
          </div>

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
    </>
  );
}
