'use client';
/**
 * The studio viewer is three.js and a GLB loader: the heaviest client bundle in the app,
 * and it is only needed on the studio route once the page is interactive. Loading it
 * through next/dynamic keeps it out of the route's initial JS, so the page can paint and
 * respond before the renderer is parsed. The placeholder keeps the layout from jumping:
 * it occupies the same box the viewer will.
 */
import dynamic from 'next/dynamic';

const StudioViewer = dynamic(() => import('@/components/StudioViewer'), {
  ssr: false,
  loading: () => <div className="viewer placeholder-box" aria-busy="true" />,
});

export default StudioViewer;
