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
  const [viewer, setViewer] = useState(false);

  /* Read after mount, never during the prerender: the page is static and must not
     branch on the query string on the server. */
  useEffect(() => {
    setViewer(new URLSearchParams(window.location.search).get('viewer') === '1');
  }, []);

  if (!viewer) return <>{still}</>;
  return (
    <div data-studio-viewer="1">
      <StudioViewer labels={labels} />
    </div>
  );
}
