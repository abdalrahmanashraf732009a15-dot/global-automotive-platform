'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { StudioViewerLabels } from './StudioViewer';

/**
 * The studio's stage: the still the design draws, or the live viewer.
 *
 * Design page 07 has no 3D entry point - the stage is the car, the camera bar and the
 * 360 note - so the viewer is opened by a parameter, not by the page: `?viewer=1` for
 * the leak test that drives 20 model switches, and `?model=<id>` for a catalogue card,
 * where opening the car is the whole point of the click (order 097, section 11).
 *
 * Nothing loads before the viewer is asked for: the three.js chunk, the renderer and
 * the GLB are all behind `dynamic(ssr:false)` and only mount once the stage is active.
 */
export default function StudioStage({
  labels,
  still,
  model,
  models,
  autoOpen = false,
  poster,
}: {
  labels: StudioViewerLabels;
  still: ReactNode;
  /** The catalogue model the page was opened on, resolved by the server. */
  model?: string;
  /** Display names for the models the page can open, so the select shows a car name. */
  models?: { id: string; name: string }[];
  /** True when the URL asked for a model: the card the visitor clicked is the activation. */
  autoOpen?: boolean;
  /** The requested model's own render, shown while its file travels. */
  poster?: string | null;
}) {
  const [viewer, setViewer] = useState(autoOpen);

  /* Read after mount, never during the prerender: the page is static and must not
     branch on the query string on the server. */
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('viewer') === '1') setViewer(true);
  }, []);

  const modelName = models?.find((m) => m.id === model)?.name ?? null;

  /* The chunk's own placeholder carries the status text: without it the stage is an
     empty 420px box for as long as the viewer's chunk takes to arrive. Memoised so the
     dynamic component keeps one identity across renders. */
  const StageLoading = useMemo(
    () =>
      dynamic(() => import('./StudioViewer'), {
        ssr: false,
        loading: () => (
          <div className="studio-stage-wrap" data-stage-status="loading">
            <div className="studio-stage" style={{ height: 420 }}>
              {poster ? (
                <img
                  src={poster}
                  alt=""
                  aria-hidden="true"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.35 }}
                />
              ) : null}
            </div>
            <div className="studio-stage-status" role="status" aria-live="polite">
              <p className="studio-stage-status-title">{labels.loadingStage ?? labels.loading}</p>
              {modelName ? (
                <p className="studio-stage-status-reason" dir="ltr">
                  {modelName}
                </p>
              ) : null}
            </div>
          </div>
        ),
      }),
    [labels.loadingStage, labels.loading, modelName, poster],
  );

  if (!viewer) return <>{still}</>;
  return (
    <div data-studio-viewer="1" data-studio-model={model ?? undefined}>
      <StageLoading labels={labels} initialModel={model} models={models} />
    </div>
  );
}
