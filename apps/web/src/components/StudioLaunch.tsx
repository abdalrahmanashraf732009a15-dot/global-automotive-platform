'use client';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { hasWebGLApi, isWebGLAvailable } from '@/lib/webgl';
import type { StudioViewerLabels } from './StudioViewer';

/**
 * The studio's entrance. At rest the page is a poster still with one visible control:
 * the three.js chunk and the WebGL renderer behind it are the heaviest thing on the
 * page, and nothing about them is useful to a visitor who does not want to customise a
 * car. The viewer is therefore fetched on activation, not on load (Option A).
 *
 * The poster carries the render's real pixel dimensions as width/height attributes, so
 * the browser reserves its box before the image arrives and the page does not shift.
 */
const StudioViewer = dynamic(() => import('./StudioViewer'), {
  ssr: false,
  /* Same height as the poster, so activating the viewer does not move the page either. */
  loading: () => <div style={{ width: '100%', height: 421, borderRadius: 12 }} aria-hidden />,
});

type Labels = {
  cta: string;
  hint: string;
  posterAlt: string;
  back: string;
  viewerLabel: string;
  webglFallback: string;
};

/** ?model= as it is right now, read on the client because the page prerenders. */
function hasModelParam(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(new URLSearchParams(window.location.search).get('model'));
}

export default function StudioLaunch({
  labels,
  viewerLabels,
}: {
  labels: Labels;
  viewerLabels: StudioViewerLabels;
}) {
  const [activated, setActivated] = useState(false);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const launchRef = useRef<HTMLButtonElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);

  /* Probed on the client: the server cannot know, and a wrong server answer would show a
     launch control that leads nowhere. The check is deliberately the cheap one: asking the
     device for a context here initialised SwiftShader during first hydration on a machine
     with no GPU (measured: 895 ms of TBT, 79% of the page's blocking time, for a visitor
     who had not asked for the 3D). Two property reads cost nothing, and a browser with
     neither constructor can never give a context. */
  useEffect(() => {
    setWebgl(hasWebGLApi());
  }, []);

  /* The real probe runs here, on the visitor's click: this is the first moment the page
     asks the device for a WebGL context. A refusal falls through to the same honest line a
     browser without the API gets, so the control is never a dead end. */
  const start = () => {
    if (!isWebGLAvailable()) {
      setWebgl(false);
      return;
    }
    setWebgl(true);
    setActivated(true);
  };

  useEffect(() => {
    if (activated) {
      /* Keyboard and screen-reader users land inside the viewer instead of back at the
         top of the page. */
      viewerRef.current?.focus();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      launchRef.current?.focus();
    }
  }, [activated]);

  if (!activated) {
    return (
      <section aria-label={labels.cta}>
        <img
          src="/models/poster-coupe.webp"
          alt={labels.posterAlt}
          width={1032}
          height={421}
          style={{ display: 'block', width: '100%', height: 'auto', borderRadius: 12 }}
        />
        {webgl === false ? (
          /* No WebGL: the still is the whole experience, and the page says so instead of
             offering a control that would fail. Reached two ways: the browser exposes no
             WebGL API at all, or it exposed one and refused the context when the visitor
             pressed the control. */
          <p role="status" data-testid="studio-launch-webgl-fallback">
            {labels.webglFallback}
          </p>
        ) : (
          <>
            <p style={{ margin: '12px 0 4px' }}>
              <button ref={launchRef} type="button" className="btn" onClick={start}>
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
        <StudioViewer labels={{ ...viewerLabels, storedPresets: hasModelParam() }} />
      </div>
    </section>
  );
}
