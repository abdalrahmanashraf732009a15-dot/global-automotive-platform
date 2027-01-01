'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { StudioViewerLabels } from './StudioViewer';
import { foldSearchText } from './SearchAutocomplete';
import {
  STUDIO_CATEGORIES,
  STUDIO_DEFAULTS,
  type StudioCategory,
  type StudioOption,
} from '@/lib/3d/studio-approved-catalog';
import {
  CUSTOM_COLOUR_CATEGORIES,
  decodeDesign,
  emptyDesign,
  encodeDesign,
  parseSavedDesigns,
  type SavedDesign,
  type StudioDesignState,
} from '@/lib/3d/studio-design-state';

const SAVE_KEY = 'vision.studio.designs.v2';

const StudioViewer = dynamic(() => import('./StudioViewer'), {
  ssr: false,
  loading: () => <div className="studio-approved-loading" aria-hidden="true" />,
});

export type StudioLabels = Record<string, string>;

/** Category title and option names for one locale, from studio.approvedCatalog. */
export interface StudioCategoryLabels {
  title: string;
  options: Record<string, string>;
}
export type StudioCatalogLabels = Record<string, StudioCategoryLabels>;

function optionOf(cat: StudioCategory, id: string | undefined): StudioOption {
  return cat.options.find((o) => o.id === id) ?? cat.options[0];
}

/**
 * Approved 3D Studio (2026-12-31): a separate full-screen section with no
 * site header/footer, modification categories in a bottom dock, and the
 * selected category's details in a panel on the physical left (a bottom
 * sheet on mobile). No car-photo strip anywhere. Every category offers
 * many options and choosing one changes the car on the stage immediately.
 * The real three.js viewer stays available at ?viewer=1.
 */
export function StudioApproved({
  locale,
  labels: L,
  catalogLabels,
  car,
  viewerLabels,
}: {
  locale: string;
  labels: StudioLabels;
  /** Both locales: the page shows one and option search matches either. */
  catalogLabels: Record<'ar' | 'en', StudioCatalogLabels>;
  car: string | null;
  viewerLabels: StudioViewerLabels;
}) {
  const ar = locale === 'ar';
  const catalog = catalogLabels[ar ? 'ar' : 'en'];
  const catTitle = (c: StudioCategory) => catalog[c.id]?.title ?? c.id;
  const modelName = (id: string | null) =>
    id === 'suv' ? L.studioSuv : id === 'mazda-3-hatchback' ? L.studioMazda3 : L.studioCoupe;
  const optionLabel = (c: StudioCategory, o: StudioOption) => catalog[c.id]?.options[o.id] ?? o.id;
  /* Arabic-folded like community/market search: «الكانتارا» finds
     «ألكانتارا», and ة/ه or ى/ي spellings match either way. */
  const matchesQuery = (c: StudioCategory, o: StudioOption, q: string) =>
    !q ||
    foldSearchText(catalogLabels.ar[c.id]?.options[o.id] ?? '').includes(q) ||
    foldSearchText(catalogLabels.en[c.id]?.options[o.id] ?? '').includes(q);
  const [model, setModel] = useState<string | null>(car);
  const [viewer, setViewer] = useState(false);
  const [activeCat, setActiveCat] = useState<string | null>('paint');
  const [panelOpen, setPanelOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [design, setDesign] = useState<StudioDesignState>(emptyDesign);
  const selections = design.selections;
  const customColors = design.customColors;
  const [past, setPast] = useState<StudioDesignState[]>([]);
  const [future, setFuture] = useState<StudioDesignState[]>([]);
  const [saved, setSaved] = useState<SavedDesign[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setViewer(params.get('viewer') === '1');
    const token = params.get('d');
    if (token) {
      const shared = decodeDesign(token);
      if (shared) {
        setDesign(shared);
        if (!car) setModel('coupe');
      } else {
        /* A malformed design link is said out loud, not silently swapped
           for the defaults as if it had opened. */
        setNotice(L.studioDesignLinkInvalid);
      }
    }
    try {
      setSaved(parseSavedDesigns(localStorage.getItem(SAVE_KEY)));
    } catch {
      /* storage unavailable: the saved list simply starts empty */
    }
    /* Mount only: the shared-design link and the saved list are read once,
       when the studio opens, not re-read over the visitor's edits. */
  }, []);

  useEffect(() => {
    if (!summaryOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSummaryOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [summaryOpen]);

  const cat = STUDIO_CATEGORIES.find((c) => c.id === activeCat) ?? null;
  const chosen = useMemo(() => {
    const map: Record<string, StudioOption> = {};
    for (const c of STUDIO_CATEGORIES) map[c.id] = optionOf(c, selections[c.id]);
    return map;
  }, [selections]);

  const lastCustomColour = useRef<{ catId: string; at: number } | null>(null);

  function apply(next: StudioDesignState, coalesce = false) {
    if (!coalesce) setPast((p) => [...p.slice(-49), design]);
    setFuture([]);
    setDesign(next);
    /* A stale «saved»/copied notice must not claim the edited design
       is the saved one. */
    setNotice(null);
  }

  function pick(catId: string, optionId: string) {
    lastCustomColour.current = null;
    const nextCustom = { ...customColors };
    delete nextCustom[catId];
    apply({ selections: { ...selections, [catId]: optionId }, customColors: nextCustom });
  }

  function pickCustomColour(catId: string, colour: string) {
    /* Dragging the colour picker fires onChange continuously; one drag is
       one undo step, not fifty shades evicting real edits from history. */
    const now = Date.now();
    const last = lastCustomColour.current;
    const coalesce = Boolean(last && last.catId === catId && now - last.at < 1000);
    lastCustomColour.current = { catId, at: now };
    apply({ selections, customColors: { ...customColors, [catId]: colour } }, coalesce);
  }

  function undo() {
    lastCustomColour.current = null;
    const prev = past[past.length - 1];
    if (!prev) return;
    setFuture((f) => [design, ...f]);
    setPast(past.slice(0, -1));
    setDesign(prev);
    setNotice(null);
  }
  function redo() {
    lastCustomColour.current = null;
    const next = future[0];
    if (!next) return;
    setPast((p) => [...p, design]);
    setFuture(future.slice(1));
    setDesign(next);
    setNotice(null);
  }

  async function share() {
    const token = encodeDesign(design);
    const url = `${window.location.origin}/${locale}/studio?car=${model ?? 'coupe'}&d=${token}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'VISION 3D Studio', url });
        return;
      }
      throw new Error('no-share');
    } catch (error) {
      /* Cancelling the system share sheet is a decision, not a failure:
         do not force a clipboard copy the visitor just declined. */
      if (error instanceof Error && error.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(url);
        setNotice(L.studioCopied);
      } catch {
        setNotice(url);
      }
    }
  }

  function save() {
    try {
      const entry: SavedDesign = { model, savedAt: Date.now(), design };
      const list = [entry, ...saved];
      localStorage.setItem(SAVE_KEY, JSON.stringify(list));
      setSaved(list);
      setNotice(L.studioSaved);
    } catch {
      /* A failed save must not read as a saved design. */
      setNotice(L.studioSaveFailed);
    }
  }

  function loadSaved(entry: SavedDesign) {
    if (entry.model) setModel(entry.model);
    apply(entry.design);
    setSummaryOpen(false);
    setNotice(L.studioSavedLoaded);
  }

  function deleteSaved(entry: SavedDesign) {
    const list = saved.filter((e) => e !== entry);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(list));
      setSaved(list);
    } catch {
      setNotice(L.studioSaveFailed);
    }
  }

  /* ---- Car selection first (entry from home / header) ---- */
  if (!model && !viewer) {
    return (
      <div className="studio-approved studio-chooser">
        <div className="studio-chooser-bar">
          <b>VISION 3D</b>
          <Link className="btn ghost" href={`/${locale}`}>
            {L.studioExit}
          </Link>
        </div>
        <div className="wrap studio-chooser-body">
          <h1>{L.studioChooseTitle}</h1>
          <p className="lead">{L.studioChooseLead}</p>
          <div className="studio-chooser-grid">
            {[
              { id: 'coupe', name: L.studioCoupe },
              { id: 'suv', name: L.studioSuv },
              { id: 'mazda-3-hatchback', name: L.studioMazda3 },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                className="studio-chooser-card"
                onClick={() => setModel(m.id)}
              >
                <span className="home-studio-badge">3D</span>
                <CarArt model={m.id} chosen={chosen} customColors={customColors} />
                <b>{m.name}</b>
                <span>{L.studioReady}</span>
              </button>
            ))}
          </div>
          {notice ? (
            <p className="studio-approved-notice" role="status">
              {notice}
            </p>
          ) : null}
          <p className="studio-chooser-note">{L.studioCatalogNote}</p>
          <Link className="btn ghost" href={`/${locale}/cars`}>
            {L.studioBrowseCatalog}
          </Link>
        </div>
      </div>
    );
  }

  const paint = customColors.paint ?? chosen.paint.color ?? '#266ae9';
  const changed = STUDIO_CATEGORIES.filter((c) => selections[c.id] !== STUDIO_DEFAULTS[c.id]);
  /* A category with both a non-default selection and a custom colour is
     one changed category, not two. */
  const changedCount = new Set([...changed.map((c) => c.id), ...Object.keys(customColors)]).size;
  const cabinStage = activeCat === 'interior' || activeCat === 'seats' || activeCat === 'lighting';

  return (
    <div className="studio-approved">
      <div className="studio-approved-bar">
        <Link className="studio-bar-btn" href={`/${locale}`}>
          {ar ? '→' : '←'} {L.studioExit}
        </Link>
        <div className="studio-approved-title">
          <b>{modelName(model)}</b>
          <button type="button" className="studio-linklike" onClick={() => setModel(null)}>
            {L.studioChangeCar}
          </button>
        </div>
        <div className="studio-approved-tools">
          {/* In viewer mode the stage shows the real 3D viewer, which does
              not receive design selections: design tools would be dead
              buttons there, so only the way back is offered. */}
          {viewer ? null : (
            <>
              <button
                type="button"
                className="studio-bar-btn"
                disabled={!past.length}
                onClick={undo}
              >
                {L.studioUndo}
              </button>
              <button
                type="button"
                className="studio-bar-btn"
                disabled={!future.length}
                onClick={redo}
              >
                {L.studioRedo}
              </button>
              <button type="button" className="studio-bar-btn" onClick={() => apply(emptyDesign())}>
                {L.studioReset}
              </button>
              <button type="button" className="studio-bar-btn" onClick={() => setSummaryOpen(true)}>
                {L.studioSummary}
                {changedCount ? <span dir="ltr"> ({changedCount})</span> : null}
              </button>
            </>
          )}
          <Link
            className="studio-bar-btn"
            href={
              viewer
                ? `/${locale}/studio?car=${model ?? 'coupe'}&d=${encodeDesign(design)}`
                : `/${locale}/studio?car=${model ?? 'coupe'}&viewer=1&d=${encodeDesign(design)}`
            }
          >
            {viewer ? L.studioBackToDesign : L.studioViewer3d}
          </Link>
          {viewer ? null : (
            <>
              <button type="button" className="studio-bar-btn" onClick={() => void share()}>
                {L.studioShare}
              </button>
              <button type="button" className="btn primary studio-save-btn" onClick={save}>
                {L.studioSave}
              </button>
            </>
          )}
        </div>
      </div>

      {notice ? (
        <p className="studio-approved-notice" role="status">
          {notice}
        </p>
      ) : null}

      <div
        className={`studio-approved-stage${!viewer && panelOpen ? ' is-panel-open' : ''}`}
        style={{ background: chosen.environment.color }}
      >
        {viewer ? (
          <div data-studio-viewer="1" className="studio-approved-viewer">
            <StudioViewer
              labels={viewerLabels}
              initialModel={model === 'suv' || model === 'mazda-3-hatchback' ? model : 'coupe'}
            />
          </div>
        ) : cabinStage ? (
          <CabinArt chosen={chosen} customColors={customColors} />
        ) : (
          <CarArt model={model ?? 'coupe'} chosen={chosen} customColors={customColors} />
        )}
        <span className="home-studio-badge studio-stage-badge">3D</span>
      </div>
      {model === 'mazda-3-hatchback' ? (
        <p className="studio-model-credit" data-model-credit="mazda-3-hatchback">
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            rel="license noopener noreferrer"
            target="_blank"
          >
            {L.studioMazdaCredit}
          </a>
        </p>
      ) : null}

      {!viewer && panelOpen && cat ? (
        <aside className="studio-panel" aria-label={catTitle(cat)}>
          <div className="studio-panel-head">
            <div>
              <h2>{catTitle(cat)}</h2>
              <span dir="ltr">
                {cat.options.length} {L.studioOptionsCount}
              </span>
            </div>
            <button
              type="button"
              className="studio-linklike"
              onClick={() => pick(cat.id, cat.options[0].id)}
            >
              {L.studioResetSection}
            </button>
            <button
              type="button"
              className="studio-panel-close"
              aria-label={L.studioClose}
              onClick={() => setPanelOpen(false)}
            >
              ×
            </button>
          </div>
          <label className="studio-panel-search">
            <span className="sr-only">{L.studioSearchOptions}</span>
            <input
              type="search"
              placeholder={L.studioSearchOptions}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="studio-options">
            {cat.options
              .filter((o) => matchesQuery(cat, o, foldSearchText(query.trim())))
              .map((o) => {
                const selected = selections[cat.id] === o.id && !customColors[cat.id];
                return (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={selected}
                    className={selected ? 'studio-option is-on' : 'studio-option'}
                    onClick={() => pick(cat.id, o.id)}
                  >
                    <span
                      className="studio-option-swatch"
                      style={{ background: o.color ?? paint }}
                      aria-hidden="true"
                    />
                    <span>{optionLabel(cat, o)}</span>
                    {selected ? <span aria-hidden="true">✓</span> : null}
                  </button>
                );
              })}
            {cat.options.every((o) => !matchesQuery(cat, o, foldSearchText(query.trim()))) &&
            query.trim() ? (
              <p className="studio-no-options">{L.studioNoOptions}</p>
            ) : null}
          </div>
          {(CUSTOM_COLOUR_CATEGORIES as readonly string[]).includes(cat.id) ? (
            <label className="studio-custom-color">
              <span>{L.studioCustomColor}</span>
              <input
                type="color"
                value={customColors[cat.id] ?? chosen[cat.id].color ?? paint}
                onChange={(e) => pickCustomColour(cat.id, e.target.value)}
              />
            </label>
          ) : null}
        </aside>
      ) : null}

      {viewer ? null : (
        <nav className="studio-dock" aria-label={L.studioCategoriesLabel}>
          {STUDIO_CATEGORIES.map((c) => {
            const on = activeCat === c.id && panelOpen;
            const isChanged = changed.includes(c) || Boolean(customColors[c.id]);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                aria-label={isChanged ? `${catTitle(c)} — ${L.studioCategoryChanged}` : catTitle(c)}
                className={on ? 'studio-dock-item is-on' : 'studio-dock-item'}
                onClick={() => {
                  if (activeCat === c.id) setPanelOpen((o) => !o);
                  else {
                    setActiveCat(c.id);
                    setPanelOpen(true);
                    setQuery('');
                  }
                }}
              >
                <svg
                  className="ico"
                  viewBox="0 0 24 24"
                  width={22}
                  height={22}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d={c.icon} />
                </svg>
                <span>
                  {catTitle(c)}
                  {isChanged ? <span className="studio-dock-changed" aria-hidden="true" /> : null}
                </span>
              </button>
            );
          })}
        </nav>
      )}

      {summaryOpen ? (
        <div
          className="studio-summary-backdrop"
          role="presentation"
          onClick={() => setSummaryOpen(false)}
        >
          <div
            className="studio-summary"
            role="dialog"
            aria-modal="true"
            aria-label={L.studioSummary}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="studio-panel-head">
              <h2>{L.studioSummary}</h2>
              <button
                type="button"
                className="studio-panel-close"
                aria-label={L.studioClose}
                onClick={() => setSummaryOpen(false)}
              >
                ×
              </button>
            </div>
            {changed.length === 0 && Object.keys(customColors).length === 0 ? (
              <p>{L.studioSummaryEmpty}</p>
            ) : (
              <ul>
                {/* One row per changed category: a custom colour is the
                    effective value of its category, not a second row
                    beside the selection it recolours. */}
                {STUDIO_CATEGORIES.filter((c) => changed.includes(c) || customColors[c.id]).map(
                  (c) => (
                    <li key={c.id}>
                      <span>{catTitle(c)}</span>
                      {customColors[c.id] ? (
                        <b dir="ltr">{customColors[c.id]}</b>
                      ) : (
                        <b>{optionLabel(c, chosen[c.id])}</b>
                      )}
                      <button
                        type="button"
                        className="studio-linklike"
                        onClick={() => {
                          setActiveCat(c.id);
                          setPanelOpen(true);
                          setSummaryOpen(false);
                          /* The dock switch clears the option search; the
                             summary edit must too, or the previous
                             category's query hides this one's options. */
                          setQuery('');
                        }}
                      >
                        {L.studioEdit}
                      </button>
                    </li>
                  ),
                )}
              </ul>
            )}
            <h3>{L.studioSavedDesigns}</h3>
            {saved.length === 0 ? (
              <p>{L.studioSavedEmpty}</p>
            ) : (
              <ul>
                {saved.map((entry, i) => (
                  <li key={`${entry.savedAt}-${i}`}>
                    <span>
                      {modelName(entry.model)}
                      {entry.savedAt ? ` · ${new Date(entry.savedAt).toLocaleString(locale)}` : ''}
                    </span>
                    <button
                      type="button"
                      className="studio-linklike"
                      onClick={() => loadSaved(entry)}
                    >
                      {L.studioLoadDesign}
                    </button>
                    <button
                      type="button"
                      className="studio-linklike"
                      onClick={() => deleteSaved(entry)}
                    >
                      {L.studioDeleteDesign}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Design 15: the cabin itself is the stage while interior/seats are edited,
 *  drawn from the same chosen colours — no invented trim data. */
function CabinArt({
  chosen,
  customColors,
}: {
  chosen: Record<string, StudioOption>;
  customColors: Record<string, string>;
}) {
  const interior = customColors.interior ?? chosen.interior.color ?? '#1c2a3b';
  const seats = customColors.seats ?? chosen.seats.color ?? '#5b6472';
  const light = chosen.lighting.value ?? 1;
  return (
    <svg
      className="studio-car-art"
      viewBox="0 0 600 280"
      width={600}
      height={280}
      role="img"
      aria-label="VISION 3D"
    >
      <rect x="30" y="24" width="540" height="232" rx="26" fill={interior} />
      <rect x="30" y="24" width="540" height="232" rx="26" fill="#ffffff" opacity={0.08 * light} />
      {/* Ambient cabin lighting: the chosen colour at the chosen
          intensity, so lighting options that differ only by colour
          visibly differ (design 15's ambient strip). */}
      <rect
        x="54"
        y="128"
        width="492"
        height="5"
        rx="2.5"
        fill={chosen.lighting.color ?? '#266ae9'}
        opacity={Math.min(1, 0.35 + 0.45 * light)}
      />
      <path d="M70 44 L530 44 L486 118 L114 118 Z" fill="#0b1b33" opacity="0.55" />
      <path
        d="M54 150 C180 122 420 122 546 150 L546 196 L54 196 Z"
        fill={interior}
        stroke="#0b1b33"
        strokeOpacity="0.35"
        strokeWidth="2"
      />
      <rect x="258" y="138" width="84" height="34" rx="6" fill="#0b1b33" opacity="0.8" />
      <circle cx="168" cy="168" r="34" fill="none" stroke={seats} strokeWidth="9" />
      <circle cx="168" cy="168" r="8" fill={seats} />
      <g fill={seats}>
        <rect x="96" y="196" width="128" height="52" rx="14" />
        <rect x="376" y="196" width="128" height="52" rx="14" />
        <rect x="118" y="168" width="84" height="40" rx="12" opacity="0.85" />
        <rect x="398" y="168" width="84" height="40" rx="12" opacity="0.85" />
      </g>
      <rect
        x="272"
        y="196"
        width="56"
        height="52"
        rx="10"
        fill={interior}
        stroke="#0b1b33"
        strokeOpacity="0.35"
        strokeWidth="2"
      />
    </svg>
  );
}

/** The stage car: every category selection is drawn on it immediately. */
function CarArt({
  model,
  chosen,
  customColors,
}: {
  model: string;
  chosen: Record<string, StudioOption>;
  customColors: Record<string, string>;
}) {
  const paint = customColors.paint ?? chosen.paint.color ?? '#266ae9';
  const tint = chosen.tint.value ?? 0;
  const spoilerH = (chosen.spoiler.value ?? 0) * 26;
  const wheelSize = 30 + ((chosen.wheels.value ?? 19) - 17) * 2.2;
  const tyreW = chosen.tyres.value ?? 1;
  const exhaustCount = Math.round(chosen.exhaust.value ?? 1);
  const light = chosen.lighting.value ?? 1;
  const suv = model === 'suv';
  const hatch = model === 'mazda-3-hatchback';
  const body = hatch
    ? 'M34 192 C70 184 112 178 152 170 L206 116 C230 94 268 82 322 82 L428 82 C472 82 502 104 528 134 L552 152 C566 162 570 176 564 192 L556 208 L488 208 A48 48 0 0 0 392 208 L208 208 A48 48 0 0 0 112 208 L46 208 C34 208 26 198 34 192 Z'
    : suv
      ? 'M40 190 C60 178 84 172 112 168 L150 104 C162 84 186 72 224 70 L392 70 C436 70 468 92 496 126 L536 146 C556 156 564 168 560 190 L552 208 L486 208 A48 48 0 0 0 390 208 L206 208 A48 48 0 0 0 110 208 L52 208 C40 208 34 198 40 190 Z'
      : 'M30 192 C72 182 116 176 158 168 L216 112 C238 92 272 82 320 82 L402 82 C446 82 480 102 510 132 L548 150 C566 160 570 176 564 192 L556 208 L488 208 A48 48 0 0 0 392 208 L208 208 A48 48 0 0 0 112 208 L44 208 C32 208 24 198 30 192 Z';
  const glass = hatch
    ? 'M222 118 L262 94 L330 94 L330 130 L206 138 Z M344 94 L424 94 C458 94 486 110 508 130 L344 130 Z'
    : suv
      ? 'M168 110 L196 84 L300 84 L300 128 L156 136 Z M314 84 L394 84 C428 84 452 100 472 124 L314 128 Z'
      : 'M228 116 L268 94 L330 94 L330 128 L212 136 Z M344 94 L404 94 C436 94 462 108 484 128 L344 128 Z';

  return (
    <svg
      className="studio-car-art"
      viewBox="0 0 600 280"
      width={600}
      height={280}
      role="img"
      aria-label="VISION 3D"
    >
      <ellipse cx="300" cy="248" rx="260" ry="16" fill="#0b1b33" opacity={0.14 * light} />
      {spoilerH > 0 ? (
        <g stroke={chosen.spoiler.color} strokeWidth="7" strokeLinecap="round">
          <line x1="52" y1={150 - spoilerH} x2="118" y2={142 - spoilerH} />
          <line x1="82" y1={146 - spoilerH} x2="88" y2="168" strokeWidth="5" />
        </g>
      ) : null}
      <path d={body} fill={paint} stroke="#0b1b33" strokeOpacity="0.18" strokeWidth="2" />
      <path d={body} fill="#ffffff" opacity={0.1 * light} />
      {/* interior + seats seen through the glass */}
      <path d={glass} fill={customColors.interior ?? chosen.interior.color} opacity="0.85" />
      <g fill={customColors.seats ?? chosen.seats.color}>
        <rect x="252" y="104" width="26" height="30" rx="7" />
        <rect x="356" y="104" width="26" height="30" rx="7" />
      </g>
      <path d={glass} fill="#0b1b33" opacity={tint} />
      <path d={glass} fill="none" stroke="#0b1b33" strokeOpacity="0.25" strokeWidth="2" />
      {/* roof */}
      <path
        d={suv ? 'M196 76 L420 76' : hatch ? 'M252 88 L442 88' : 'M262 88 L420 88'}
        stroke={chosen.roof.color}
        strokeWidth="9"
        strokeLinecap="round"
      />
      {/* grille + lights (front, right side) */}
      <rect x="540" y="158" width="20" height="30" rx="6" fill={chosen.grille.color} />
      <path d="M516 150 L552 160 L548 172 L514 164 Z" fill={chosen.lights.color} />
      <path d="M38 162 L66 156 L68 170 L40 176 Z" fill={chosen.lights.color} opacity="0.9" />
      {/* mirror */}
      <rect x="466" y="122" width="26" height="15" rx="6" fill={chosen.mirrors.color} />
      {/* splitters + bumpers */}
      <rect
        x="520"
        y="202"
        width="42"
        height={7 * (chosen.splitters.value ?? 1)}
        rx="3"
        fill={chosen.splitters.color}
      />
      <rect
        x="34"
        y="202"
        width="36"
        height={7 * (chosen.splitters.value ?? 1)}
        rx="3"
        fill={chosen.splitters.color}
      />
      <rect
        x="532"
        y="184"
        width="28"
        height={10 * (chosen.bumpers.value ?? 1)}
        rx="5"
        fill={chosen.bumpers.color}
        opacity="0.85"
      />
      {/* exhaust */}
      {Array.from({ length: exhaustCount }, (_, i) => (
        <rect
          key={i}
          x={26 - i * 2}
          y={214 + i * 9}
          width="22"
          height="7"
          rx="3.5"
          fill={chosen.exhaust.color}
          stroke="#0b1b33"
          strokeOpacity="0.3"
        />
      ))}
      {/* wheels + tyres */}
      {[160, 440].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="208" r={wheelSize * tyreW} fill="#14171c" />
          <circle
            cx={cx}
            cy="208"
            r={wheelSize * tyreW}
            fill="none"
            stroke={chosen.tyres.color}
            strokeWidth="2"
            strokeDasharray="5 7"
            opacity="0.8"
          />
          <circle
            cx={cx}
            cy="208"
            r={wheelSize * 0.58}
            fill="none"
            stroke={chosen.wheels.color}
            strokeWidth="6"
          />
          {Array.from({ length: 3 + ((chosen.wheels.variant ?? 0) % 4) }, (_, i) => {
            const a = (i / (3 + ((chosen.wheels.variant ?? 0) % 4))) * Math.PI * 2;
            return (
              <line
                key={i}
                x1={cx}
                y1="208"
                x2={cx + Math.cos(a) * wheelSize * 0.55}
                y2={208 + Math.sin(a) * wheelSize * 0.55}
                stroke={chosen.wheels.color}
                strokeWidth="5"
                strokeLinecap="round"
              />
            );
          })}
          <circle cx={cx} cy="208" r="6" fill={chosen.wheels.color} />
        </g>
      ))}
      <rect
        x="0"
        y="0"
        width="600"
        height="280"
        fill="#ffd9a0"
        opacity={Math.max(0, (1 - light) * 0.18)}
      />
    </svg>
  );
}
