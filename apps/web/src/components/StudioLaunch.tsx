'use client';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { isWebGLAvailable } from '@/lib/webgl';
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
  /* Only read by the studio layout, where the entrance sits in the page's own hero and
     carries a second, quieter control next to the launch button. */
  more?: string;
};

/** ?model= as it is right now, read on the client because the page prerenders. */
function hasModelParam(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(new URLSearchParams(window.location.search).get('model'));
}

export default function StudioLaunch({
  labels,
  viewerLabels,
  variant = 'plain',
}: {
  labels: Labels;
  viewerLabels: StudioViewerLabels;
  variant?: 'plain' | 'studio';
}) {
  const [activated, setActivated] = useState(false);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const launchRef = useRef<HTMLButtonElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);

  /* Probed on the client: the server cannot know, and a wrong server answer would show a
     launch control that leads nowhere. */
  useEffect(() => {
    setWebgl(isWebGLAvailable());
  }, []);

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
    /* The studio layout: the two controls, then the still on its lit platform. The
       "more" control is a link to the credits block, never a button, so the launch
       control stays the first thing a keyboard or a test reaches. */
    if (variant === 'studio') {
      return (
        <section className="std-launch" aria-label={labels.cta}>
          <div className="std-actions">
            {labels.more && (
              <a className="std-btn" href="#studio-credits">
                {labels.more}
              </a>
            )}
            {webgl === false ? (
              /* No WebGL: the still is the whole experience, and the page says so
                 instead of offering a control that would fail. */
              <p role="status" className="std-hint" data-testid="studio-launch-webgl-fallback">
                {labels.webglFallback}
              </p>
            ) : (
              <button
                ref={launchRef}
                type="button"
                className="std-btn std-btn-primary"
                onClick={() => setActivated(true)}
              >
                <span className="std-play" aria-hidden>
                  ▶
                </span>
                {labels.cta}
              </button>
            )}
          </div>
          <div className="std-stage">
            <span className="std-ring" aria-hidden />
            <img
              className="std-stage-img"
              src="/models/poster-coupe.webp"
              alt={labels.posterAlt}
              width={1032}
              height={421}
            />
          </div>
          {webgl !== false && <p className="std-hint">{labels.hint}</p>}
        </section>
      );
    }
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
                onClick={() => setActivated(true)}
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
          className={variant === 'studio' ? 'std-btn' : 'btn'}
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
