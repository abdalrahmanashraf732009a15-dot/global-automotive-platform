'use client';

/**
 * The studio stage as the page mounts it (WP7).
 *
 * The 3D chunk is the heaviest thing on this page, so it is fetched on activation and
 * not before: at rest the stage is the coupe poster and one control, which is also the
 * fallback a device without WebGL keeps for good (e2e/studio-launch-gate.spec.ts and
 * e2e/studio-fallback.spec.ts measure exactly that).
 */
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { isWebGLAvailable } from '@/lib/webgl';
import { useDesign } from './DesignProvider';
import type { CarViewerLabels } from './CarViewer';

const CarViewer = dynamic(() => import('./CarViewer'), {
  ssr: false,
  loading: () => <div className="studio3d-canvas-skeleton" aria-hidden="true" />,
});

export type StudioStageLabels = CarViewerLabels & {
  cta: string;
  hint: string;
  posterAlt: string;
  back: string;
  modelLabel: string;
  models: Record<string, string>;
  /** The user-facing statement that this is an internal test model, in both languages. */
  internalNote: string;
};

export default function StudioStage({ labels }: { labels: StudioStageLabels }) {
  const { config, models, wheels, command, selectModel } = useDesign();
  const [activated, setActivated] = useState(false);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const launchRef = useRef<HTMLButtonElement | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const returnFocus = useRef(false);
  const scrollAtLaunch = useRef(0);

  useEffect(() => {
    setWebgl(isWebGLAvailable());
  }, []);

  useEffect(() => {
    if (activated) {
      viewerRef.current?.focus();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      launchRef.current?.focus({ preventScroll: true });
      window.scrollTo(0, scrollAtLaunch.current);
    }
  }, [activated]);

  const empty = models.length === 0;

  return (
    <section aria-label={labels.cta} data-studio-stage={activated ? 'viewer' : 'rest'}>
      <p className="studio3d-internal" role="note" data-studio-internal="true">
        {labels.internalNote}
      </p>
      {!activated && (
        <>
          <div className="studio-stagewrap">
            <span className="studio-platform" aria-hidden="true" />
            <img
              src="/models/poster-coupe.webp"
              alt={labels.posterAlt}
              width={1032}
              height={421}
              className="studio3d-poster"
            />
          </div>
          {empty || webgl === false ? (
            <p role="status" data-testid="studio-launch-webgl-fallback" className="studio3d-note">
              {empty ? labels.loadFailed : labels.webglUnavailable}
            </p>
          ) : (
            <>
              <p className="studio3d-launch-row">
                <button
                  ref={launchRef}
                  type="button"
                  className="studio-btn studio-btn-cyan"
                  onClick={() => {
                    scrollAtLaunch.current = window.scrollY;
                    setActivated(true);
                  }}
                >
                  {labels.cta}
                </button>
              </p>
              <p className="studio3d-note">{labels.hint}</p>
            </>
          )}
        </>
      )}

      {activated && (
        <>
          <div className="studio3d-stage-bar">
            <label className="studio3d-model-picker">
              <span>{labels.modelLabel}</span>
              <select value={config.modelId} onChange={(event) => selectModel(event.target.value)}>
                {models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {labels.models[model.labelKey] ?? model.id}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="studio-btn"
              onClick={() => {
                returnFocus.current = true;
                setActivated(false);
              }}
            >
              {labels.back}
            </button>
          </div>
          <div
            ref={viewerRef}
            tabIndex={-1}
            aria-label={labels.viewerLabel}
            className="studio3d-viewer"
          >
            <CarViewer
              config={config}
              models={models}
              wheels={wheels}
              command={command}
              labels={{
                loading: labels.loading,
                loadFailed: labels.loadFailed,
                webglUnavailable: labels.webglUnavailable,
                canvasHint: labels.canvasHint,
                viewerLabel: labels.viewerLabel,
              }}
            />
          </div>
        </>
      )}
    </section>
  );
}
