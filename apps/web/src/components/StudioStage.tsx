'use client';
import dynamic from 'next/dynamic';
import { useEffect, useState, type ReactNode } from 'react';
import type { StudioViewerLabels } from './StudioViewer';

/* The viewer itself is a separate chunk, fetched only by a visitor who asks for it:
   three.js and the renderer behind it are the heaviest thing in the app, and the
   studio's stage is a still for everyone else. */
const StudioViewer = dynamic(() => import('./StudioViewer'), {
  ssr: false,
  loading: () => <div style={{ width: '100%', height: 420, borderRadius: 12 }} aria-hidden />,
});

/**
 * The studio's stage: the still the design draws, or the live viewer when the URL asks
 * for it with `?viewer=1`.
 *
 * Design page 07 has no 3D entry point - the stage is the car, the camera bar and the
 * 360 note - so no shipping page mounts the viewer. The viewer is still the code that
 * loads a model, disposes it and loads the next one, and the only test that proves a
 * model switch leaves nothing behind (e2e/studio.spec.ts: 20 switches return
 * renderer.info.memory to baseline) needs a live viewer to drive. This is that surface:
 * a parameter, not a page, so the bundle budget measures the same routes it did and a
 * visitor who does not ask for it gets exactly the page that shipped.
 */
export default function StudioStage({
  labels,
  still,
}: {
  labels: StudioViewerLabels;
  still: ReactNode;
}) {
  /* The owner's decision (22 Dec, voice 216593131): the visitor walks in and the car is
     already there, turning under their finger. The poster is a loading state, not the stage. */
  const [viewer, setViewer] = useState(true);

  /* Read after mount, never during the prerender: the page is static and must not
     branch on the query string on the server. */
  useEffect(() => {
    /* ?viewer=0 still asks for the still, which the poster path and its tests use. */
    const asked = new URLSearchParams(window.location.search).get('viewer');
    if (asked === '0') setViewer(false);
    /* The poster's play button asks for the viewer without a navigation: the same mount
       the ?viewer=1 path performs, so the e2e that drives that parameter still covers it. */
    const onOpen = () => setViewer(true);
    window.addEventListener('gap:open-viewer', onOpen);
    return () => window.removeEventListener('gap:open-viewer', onOpen);
  }, []);

  /* The stage's caption bar and its demo view row belong to the still: with the viewer
     mounted they printed "360 Interactive View" across the car and stacked a second,
     overlapping row of camera buttons under the viewer's own. */
  useEffect(() => {
    document.documentElement.dataset.studioViewer = viewer ? '1' : '';
  }, [viewer]);

  if (!viewer) return <>{still}</>;
  return (
    <div data-studio-viewer="1">
      <StudioViewer labels={labels} />
    </div>
  );
}
