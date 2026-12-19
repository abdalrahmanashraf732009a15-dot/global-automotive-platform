'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { isWebGLAvailable } from '@/lib/webgl';
import type { StudioViewerLabels } from './StudioViewer';

/**
 * The studio's entrance. At rest the page is a poster still with one visible control:
 * the three.js chunk and the WebGL renderer behind it are the heaviest thing on the
 * page, and nothing about them is useful to a visitor who does not want to customise a
 * car. The viewer is therefore fetched on activation, not on load (Option A).
 *
 * `?model=<id>` is an activation: a catalogue card links here on that car, so the page
 * opens the viewer on it instead of asking the visitor to press a button and then
 * showing them the generic coupe (order 097, section 11). The still before that is the
 * requested model's own render, never a poster of a different car.
 *
 * The poster carries the render's real pixel dimensions as width/height attributes, so
 * the browser reserves its box before the image arrives and the page does not shift.
 */
type Labels = {
  cta: string;
  hint: string;
  posterAlt: string;
  back: string;
  viewerLabel: string;
  webglFallback: string;
};

/** A model the page can open, so the poster and the status name the car, not its id. */
export type LaunchModel = { id: string; name: string; render?: string | null };

/** ?model= as it is right now, read on the client because the page prerenders. */
function modelParam(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('model');
}

export default function StudioLaunch({
  labels,
  viewerLabels,
  models = [],
  initialModel,
}: {
  labels: Labels;
  viewerLabels: StudioViewerLabels;
  models?: LaunchModel[];
  /** The model resolved on the server, so the first paint is already about that car. */
  initialModel?: string;
}) {
  const [activated, setActivated] = useState(Boolean(initialModel));
  const [model, setModel] = useState<string | null>(initialModel ?? null);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const launchRef = useRef<HTMLButtonElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);
  /* Where the visitor was when they asked for the viewer: coming back has to put them
     there, not at the top of the page. */
  const scrollAtLaunch = useRef(0);

  /* Probed on the client: the server cannot know, and a wrong server answer would show a
     launch control that leads nowhere. */
  useEffect(() => {
    setWebgl(isWebGLAvailable());
  }, []);

  /* A model in the URL is the visitor's request: open it. Read after mount, because the
     page prerenders and the query string is not part of it. */
  useEffect(() => {
    const requested = modelParam();
    if (!requested) return;
    setModel(requested);
    setActivated(true);
  }, []);

  useEffect(() => {
    if (activated) {
      /* Keyboard and screen-reader users land inside the viewer instead of back at the
         top of the page. */
      viewerRef.current?.focus();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      /* preventScroll: focusing a button near the top of the page scrolls it into view,
         which undid the restore below (measured: 300 px -> 0). */
      launchRef.current?.focus({ preventScroll: true });
      window.scrollTo(0, scrollAtLaunch.current);
    }
  }, [activated]);

  const modelName = models.find((m) => m.id === model)?.name ?? null;
  const modelRender = models.find((m) => m.id === model)?.render ?? null;

  /* The chunk's placeholder carries the status: an empty box while the viewer's chunk
     arrives is the stage with no explanation, which is what section 11 asks to fix. */
  const Viewer = useMemo(
    () =>
      dynamic(() => import('./StudioViewer'), {
        ssr: false,
        loading: () => (
          <div className="studio-stage-wrap" data-stage-status="loading">
            <div className="studio-stage" style={{ height: 421 }}>
              {modelRender ? (
                <img
                  src={modelRender}
                  alt=""
                  aria-hidden="true"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.35 }}
                />
              ) : null}
            </div>
            <div className="studio-stage-status" role="status" aria-live="polite">
              <p className="studio-stage-status-title">
                {viewerLabels.loadingStage ?? viewerLabels.loading}
              </p>
              {modelName ? (
                <p className="studio-stage-status-reason" dir="ltr">
                  {modelName}
                </p>
              ) : null}
            </div>
          </div>
        ),
      }),
    [viewerLabels.loadingStage, viewerLabels.loading, modelName, modelRender],
  );

  if (!activated) {
    return (
      <section aria-label={labels.cta}>
        <div className="studio-stagewrap">
          {/* The design puts the car on a glowing circular platform. It is drawn, not
            photographed, and it carries no information, so it stays out of the
            accessibility tree. */}
          <span className="studio-platform" aria-hidden="true" />
          <img
            src={modelRender ?? '/models/poster-coupe.webp'}
            alt={modelName ?? labels.posterAlt}
            width={1032}
            height={421}
            style={{ display: 'block', width: '100%', height: 'auto', borderRadius: 12 }}
          />
        </div>
        {webgl === false ? (
          /* No WebGL: the still is the whole experience, and the page says so instead of
             offering a control that would fail. */
          <p role="status" data-testid="studio-launch-webgl-fallback">
            {labels.webglFallback}
          </p>
        ) : (
          <>
            <p style={{ margin: '12px 0 4px' }}>
              <button
                ref={launchRef}
                type="button"
                className="btn"
                onClick={() => {
                  scrollAtLaunch.current = window.scrollY;
                  setActivated(true);
                }}
              >
                {labels.cta}
              </button>
            </p>
            <p className="note" style={{ margin: 0, fontSize: 14 }}>
              {labels.hint}
            </p>
          </>
        )}
      </section>
    );
  }

  return (
    <section aria-label={labels.viewerLabel}>
      <p style={{ margin: '0 0 8px' }}>
        <button
          type="button"
          className="btn"
          onClick={() => {
            returnFocus.current = true;
            setActivated(false);
          }}
        >
          {labels.back}
        </button>
      </p>
      <div
        ref={viewerRef}
        tabIndex={-1}
        aria-label={labels.viewerLabel}
        style={{ outline: 'none' }}
      >
        {/* The viewer only exists after activation, so this is always the client: the
            stored-preset question is answered from the query string here, not by the
            page, which prerenders and cannot know it. */}
        <Viewer
          labels={{ ...viewerLabels, storedPresets: Boolean(model) }}
          initialModel={model ?? undefined}
          models={models.map((m) => ({ id: m.id, name: m.name }))}
        />
      </div>
    </section>
  );
}
