'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StudioViewerLabels } from '../StudioViewer';
import {
  BODY_PAINTS,
  EXPOSURE_MAX,
  EXPOSURE_MIN,
  FACTORY_DESIGN,
  INTERIOR_COLOURS,
  STUDIO_FEATURES,
  decodeDesign,
  diffDesigns,
  designQuery,
  encodeDesign,
  type LightingEnv,
  type StudioDesign,
  type StudioModelId,
  type WheelDesign,
} from '@/lib/3d/studio-config';
import type { CameraPresetCode } from '@/lib/camera-presets';
import { isSnapshotDataUrlWithinCap } from '@/lib/3d/studio-limits';
import { DECLARED_CATEGORIES, LIGHTING_OPTIONS, WHEEL_OPTIONS } from '@/lib/3d/part-catalog';
import StudioBlockedPanel from './StudioBlockedPanel';
import StudioCompare from './StudioCompare';
import StudioFeatureGrid from './StudioFeatureGrid';
import StudioOptionGrid from './StudioOptionGrid';
import StudioRender from './StudioRender';
import StudioShare from './StudioShare';

/**
 * The configurator (WP46).
 *
 * The viewer is the renderer; this component is the control surface. They are separate
 * client trees that talk over window events, which is the pattern the preset buttons
 * already use: the panel dispatches one `gap:set-design` per intent, and the viewer
 * reports back with `gap:design-changed` and `gap:capabilities`. That keeps three.js out
 * of the panel's chunk and keeps one source of truth for what is on screen.
 *
 * The studio is fetched on demand, because three.js is the heaviest thing in the app.
 */
const StudioViewer = dynamic(() => import('../StudioViewer'), {
  ssr: false,
  loading: () => <div className="studio-build-loading" aria-hidden="true" />,
});

const SAVE_KEY = 'vision.studio.designs.v1';
/** Saved-design tokens kept on this device; the save path already trimmed
 *  to this, and the read path now bounds itself the same way. */
const MAX_SAVED_TOKENS = 12;
/** A real design token is ~60 characters; anything far past this is not one. */
const MAX_SAVED_TOKEN_CHARS = 512;
/** Raw stored value ceiling: past this the list is unreadable, not parsed. */
const MAX_SAVED_RAW_CHARS = 256 * 1024;

export type StudioBuildLabels = {
  title: string;
  intro: string;
  viewerLabel: string;
  groups: {
    model: string;
    body: string;
    wheels: string;
    lighting: string;
    interior: string;
    camera: string;
  };
  modelNames: Record<string, string>;
  paintNames: Record<string, string>;
  interiorNames: Record<string, string>;
  wheelNames: Record<string, string>;
  lightingNames: Record<string, string>;
  cameraNames: Record<string, string>;
  interiorShipped: string;
  exposureLabel: string;
  /** Carries the value as {value}; replaced in the browser, because the page is a server component. */
  exposureValue: string;
  inside: string;
  outside: string;
  insideUnavailable: string;
  featureState: { live: string; blocked: string };
  featuresTitle: string;
  featuresSummary: string;
  featureNames: Record<string, string>;
  featureNotes: Record<string, string>;
  /** Names of the design fields the compare panel prints. */
  fieldNames: Record<string, string>;
  blockedTitle: string;
  blockedNote: string;
  blockedNeeds: Record<string, string>;
  compare: {
    title: string;
    original: string;
    modified: string;
    change: string;
    none: string;
    toggleOn: string;
    toggleOff: string;
  };
  render: {
    title: string;
    label: string;
    busy: string;
    download: string;
    error: string;
    /** Snapshot rendered but past the size cap; falls back to `error` until wired. */
    tooLarge?: string;
    fileName: string;
  };
  share: {
    title: string;
    save: string;
    saved: string;
    share: string;
    copied: string;
    count: string;
    /** Carries the cap as {limit}; replaced in the browser, like `count`. */
    limitReached?: string;
    /** The browser refused/unreadable storage; this build was not saved. */
    saveFailed?: string;
  };
  webglUnavailable: string;
};

type Capabilities = { hasInterior: boolean; ready: boolean };

function readDesign(): StudioDesign {
  if (typeof window === 'undefined') return FACTORY_DESIGN;
  const fromUrl = decodeDesign(new URLSearchParams(window.location.search).get('d'));
  return fromUrl ?? FACTORY_DESIGN;
}

function readSaved(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw || raw.length > MAX_SAVED_RAW_CHARS) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed
          .filter((v): v is string => typeof v === 'string' && v.length <= MAX_SAVED_TOKEN_CHARS)
          .slice(0, MAX_SAVED_TOKENS)
      : [];
  } catch {
    return [];
  }
}

export default function StudioConfigurator({
  labels,
  viewerLabels,
}: {
  labels: StudioBuildLabels;
  viewerLabels: StudioViewerLabels;
}) {
  const [design, setDesign] = useState<StudioDesign>(FACTORY_DESIGN);
  const [capabilities, setCapabilities] = useState<Capabilities>({
    hasInterior: false,
    ready: false,
  });
  const [renderBusy, setRenderBusy] = useState(false);
  const [renderImage, setRenderImage] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(0);
  /* A refused save says why (limit reached / storage refused) instead of
     silently keeping the old count as if the build had saved. */
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(false);
  const [glUnavailable, setGlUnavailable] = useState(false);
  const designRef = useRef(design);
  designRef.current = design;
  /* The design the renderer last reported. While a compare is on, the stage shows the
     factory car, so the panel keeps the visitor's design and shows the difference. */
  const reported = useRef<StudioDesign | null>(null);

  useEffect(() => {
    const initial = readDesign();
    setDesign(initial);
    designRef.current = initial;
    /* The design link (?d=) must reach the viewer, not only the panel. If
       the viewer chunk has not mounted yet, gap:viewer-ready re-pushes. */
    window.dispatchEvent(new CustomEvent('gap:set-design', { detail: initial }));
    setSaved(readSaved().length);
  }, []);

  /* The viewer's own controls stay live on this page, so its state wins: a change made
     with its swatches arrives here as a design change. */
  useEffect(() => {
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<Partial<StudioDesign>>).detail;
      if (!detail) return;
      reported.current = { ...FACTORY_DESIGN, ...detail };
      setDesign((prev) => ({ ...prev, ...detail }));
    };
    const onCapabilities = (e: Event) => {
      const detail = (e as CustomEvent<Capabilities>).detail;
      if (detail) setCapabilities({ hasInterior: detail.hasInterior, ready: detail.ready });
    };
    const onSnapshot = (e: Event) => {
      const detail = (e as CustomEvent<{ dataUrl?: string; error?: string }>).detail;
      setRenderBusy(false);
      if (detail?.dataUrl && isSnapshotDataUrlWithinCap(detail.dataUrl)) {
        setRenderImage(detail.dataUrl);
        setRenderError(null);
      } else {
        /* A snapshot past the size cap is refused like a failed render,
           and the previous image is cleared so it cannot pass as this
           render's result. The too-large cause keeps its own code so the
           panel can name it instead of the generic render error. */
        if (detail?.dataUrl) setRenderImage(null);
        setRenderError(
          detail?.error === 'snapshot-too-large' || detail?.dataUrl
            ? 'snapshot-too-large'
            : (detail?.error ?? 'render-failed'),
        );
      }
    };
    const onViewerReady = () => {
      window.dispatchEvent(new CustomEvent('gap:set-design', { detail: designRef.current }));
    };
    window.addEventListener('gap:design-changed', onChanged);
    window.addEventListener('gap:capabilities', onCapabilities);
    window.addEventListener('gap:snapshot:result', onSnapshot);
    window.addEventListener('gap:viewer-ready', onViewerReady);
    return () => {
      window.removeEventListener('gap:design-changed', onChanged);
      window.removeEventListener('gap:capabilities', onCapabilities);
      window.removeEventListener('gap:snapshot:result', onSnapshot);
      window.removeEventListener('gap:viewer-ready', onViewerReady);
    };
  }, []);

  const push = useCallback((next: StudioDesign) => {
    setDesign(next);
    window.dispatchEvent(new CustomEvent('gap:set-design', { detail: next }));
  }, []);

  const apply = useCallback(
    (patch: Partial<StudioDesign>) => {
      /* Editing after a refused save: the old refusal no longer describes
         this build, so it does not linger over the new one. */
      setSaveNotice(null);
      push({ ...design, ...patch });
    },
    [design, push],
  );

  /* The link is the design, so it is written as the visitor changes the car: a reload,
     a Back or a copy of the address bar all reopen the same build. */
  const wroteDesignUrl = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!wroteDesignUrl.current) {
      /* First run is the factory default before the link is read; writing it
         would replace the shared design in the address bar. */
      wroteDesignUrl.current = true;
      return;
    }
    const url = `${window.location.pathname}?${designQuery(design)}`;
    window.history.replaceState(null, '', url);
  }, [design]);

  const changes = useMemo(() => diffDesigns(FACTORY_DESIGN, design), [design]);

  const featureRows = useMemo(
    () =>
      STUDIO_FEATURES.map((feature) => ({
        id: feature.id,
        label: labels.featureNames[feature.id] ?? feature.id,
        state: feature.state,
        note: feature.state === 'blocked' ? labels.featureNotes[feature.id] : undefined,
      })),
    [labels.featureNames, labels.featureNotes],
  );

  const blockedItems = useMemo(
    () =>
      DECLARED_CATEGORIES.map((category) => ({
        id: category.id,
        label: labels.featureNames[category.id] ?? category.id,
        needs: labels.blockedNeeds[category.needs] ?? category.needs,
      })),
    [labels.blockedNeeds, labels.featureNames],
  );

  const interiorAvailable = capabilities.hasInterior;
  const inside = design.camera.startsWith('interior');

  const onRender = useCallback(() => {
    setRenderBusy(true);
    setRenderError(null);
    window.dispatchEvent(new CustomEvent('gap:snapshot'));
  }, []);

  const onShare = useCallback(() => {
    const url = `${window.location.origin}${window.location.pathname}?${designQuery(design)}`;
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 4000);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(done, () => setCopied(false));
      return;
    }
    setCopied(false);
  }, [design]);

  const onSave = useCallback(() => {
    const token = encodeDesign(design);
    /* An unreadable oversize stored value is left untouched rather than
       overwritten as if the saved list had been empty — and the refusal
       is said out loud, not swallowed. */
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (raw && raw.length > MAX_SAVED_RAW_CHARS) {
        setSaveNotice(labels.share.saveFailed ?? null);
        return;
      }
    } catch {
      setSaveNotice(labels.share.saveFailed ?? null);
      return;
    }
    const list = readSaved();
    /* At the cap a new build is refused, never saved by silently
       evicting the oldest design (same rule as the approved studio).
       Re-saving an already-saved build only moves it to the front. */
    if (list.length >= MAX_SAVED_TOKENS && !list.includes(token)) {
      setSaved(list.length);
      setSaveNotice(
        labels.share.limitReached?.replace('{limit}', String(MAX_SAVED_TOKENS)) ?? null,
      );
      return;
    }
    const next = [token, ...list.filter((t) => t !== token)].slice(0, MAX_SAVED_TOKENS);
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(next));
      setSaved(next.length);
      setSaveNotice(null);
    } catch {
      /* The browser refused the write: this build was not saved and the
         designs already stored are unchanged. */
      setSaved(list.length);
      setSaveNotice(labels.share.saveFailed ?? null);
    }
  }, [design, labels.share.limitReached, labels.share.saveFailed]);

  const onToggleCompare = useCallback(() => {
    setCompareOn((on) => {
      const next = !on;
      const target = next ? FACTORY_DESIGN : (reported.current ?? design);
      window.dispatchEvent(new CustomEvent('gap:set-design', { detail: target }));
      return next;
    });
  }, [design]);

  return (
    <div className="studio-config">
      <header className="studio-build-head">
        <h1 className="studio-build-h1">{labels.title}</h1>
        <p className="studio-build-intro">{labels.intro}</p>
      </header>

      <div className="studio-build-body">
        <div className="studio-build-stage" data-studio-build-stage="1">
          <StudioViewer labels={viewerLabels} chrome={false} onGlStateChange={setGlUnavailable} />
          {glUnavailable ? (
            <p className="studio-build-hint" role="status" data-webgl-unavailable="1">
              {labels.webglUnavailable}
            </p>
          ) : null}
          <div className="studio-build-view">
            <button
              type="button"
              className="studio-build-action"
              disabled={glUnavailable}
              aria-pressed={!inside}
              onClick={() => apply({ camera: '360' })}
              data-view="outside"
            >
              {labels.outside}
            </button>
            <button
              type="button"
              className="studio-build-action"
              aria-pressed={inside}
              disabled={glUnavailable || !interiorAvailable}
              aria-describedby={interiorAvailable ? undefined : 'studio-build-no-interior'}
              onClick={() => apply({ camera: 'interior_driver' })}
              data-view="inside"
            >
              {labels.inside}
            </button>
          </div>
          {!interiorAvailable ? (
            <p id="studio-build-no-interior" className="studio-build-hint" data-no-interior="1">
              {labels.insideUnavailable}
            </p>
          ) : null}
        </div>

        <div className="studio-build-panels">
          <StudioOptionGrid
            disabled={glUnavailable}
            legend={labels.groups.model}
            value={design.model}
            options={(['coupe', 'suv', 'test_sport_001', 'test_suv_001'] as StudioModelId[]).map(
              (id) => ({ id, label: labels.modelNames[id] ?? id }),
            )}
            onChange={(id) => apply({ model: id as StudioModelId })}
          />

          <StudioOptionGrid
            disabled={glUnavailable}
            legend={labels.groups.body}
            value={BODY_PAINTS[design.paint]?.key ?? null}
            options={BODY_PAINTS.map((paint) => ({
              id: paint.key,
              label: labels.paintNames[paint.key] ?? paint.key,
              swatch: paint.color,
            }))}
            onChange={(key) => {
              const index = BODY_PAINTS.findIndex((p) => p.key === key);
              if (index >= 0) apply({ paint: index });
            }}
          />

          <StudioOptionGrid
            disabled={glUnavailable}
            legend={labels.groups.wheels}
            value={design.wheels}
            options={WHEEL_OPTIONS.map((wheel) => ({
              id: wheel.id,
              label: labels.wheelNames[wheel.id] ?? wheel.id,
            }))}
            onChange={(id) => apply({ wheels: id as WheelDesign })}
          />

          <StudioOptionGrid
            disabled={glUnavailable}
            legend={labels.groups.lighting}
            value={design.env}
            options={LIGHTING_OPTIONS.map((option) => ({
              id: option.id,
              label: labels.lightingNames[option.id] ?? option.id,
            }))}
            onChange={(id) => apply({ env: id as LightingEnv })}
          />

          <fieldset className="studio-build-group">
            <legend className="studio-build-legend">{labels.exposureLabel}</legend>
            <input
              className="studio-build-range"
              disabled={glUnavailable}
              type="range"
              min={EXPOSURE_MIN}
              max={EXPOSURE_MAX}
              step={0.05}
              value={design.exposure}
              aria-label={labels.exposureLabel}
              data-exposure={design.exposure}
              onChange={(e) => apply({ exposure: Number(e.target.value) })}
            />
            <output className="studio-build-hint">
              {labels.exposureValue.replace('{value}', design.exposure.toFixed(2))}
            </output>
          </fieldset>

          <StudioOptionGrid
            disabled={glUnavailable}
            legend={labels.groups.interior}
            value={design.interiorColour ?? 'shipped'}
            hint={interiorAvailable ? undefined : labels.insideUnavailable}
            options={[
              { id: 'shipped', label: labels.interiorShipped },
              ...INTERIOR_COLOURS.map((colour) => ({
                id: colour.key,
                label: labels.interiorNames[colour.key] ?? colour.key,
                swatch: colour.color,
              })),
            ]}
            onChange={(id) => apply({ interiorColour: id === 'shipped' ? null : id })}
          />

          <StudioOptionGrid
            disabled={glUnavailable}
            legend={labels.groups.camera}
            value={design.camera}
            options={(
              [
                '360',
                'exterior_front_quarter',
                'exterior_side',
                'exterior_rear',
                'interior_driver',
                'interior_dashboard',
                'interior_seats',
              ] as CameraPresetCode[]
            ).map((code) => ({ id: code, label: labels.cameraNames[code] ?? code }))}
            onChange={(code) => apply({ camera: code as CameraPresetCode })}
          />

          <StudioRender
            title={labels.render.title}
            label={labels.render.label}
            busyLabel={labels.render.busy}
            downloadLabel={labels.render.download}
            errorLabel={
              renderError === 'snapshot-too-large'
                ? (labels.render.tooLarge ?? labels.render.error)
                : labels.render.error
            }
            fileName={labels.render.fileName}
            imageUrl={renderImage}
            busy={renderBusy}
            error={renderError}
            onRender={onRender}
          />

          <StudioCompare
            title={labels.compare.title}
            originalLabel={labels.compare.original}
            modifiedLabel={labels.compare.modified}
            changeLabel={labels.compare.change}
            noneLabel={labels.compare.none}
            toggleOnLabel={labels.compare.toggleOn}
            toggleOffLabel={labels.compare.toggleOff}
            changes={changes.map((change) => ({
              field: change.field,
              label: labels.fieldNames[change.field] ?? change.field,
              from: change.from,
              to: change.to,
            }))}
            on={compareOn}
            onToggle={onToggleCompare}
          />

          <StudioShare
            title={labels.share.title}
            saveLabel={labels.share.save}
            savedLabel={labels.share.saved}
            shareLabel={labels.share.share}
            copiedLabel={labels.share.copied}
            saveCountLabel={labels.share.count.replace('{count}', String(saved))}
            saveCount={saved}
            saveNotice={saveNotice}
            copied={copied}
            onSave={onSave}
            onShare={onShare}
          />

          <StudioBlockedPanel
            title={labels.blockedTitle}
            note={labels.blockedNote}
            items={blockedItems}
          />

          <StudioFeatureGrid
            title={labels.featuresTitle}
            liveLabel={labels.featureState.live}
            blockedLabel={labels.featureState.blocked}
            summary={labels.featuresSummary}
            features={featureRows}
          />
        </div>
      </div>
    </div>
  );
}
