'use client';

/**
 * The stage toolbar (WP7).
 *
 * It used to be four buttons drawn by the page with nothing behind them. They now send
 * a command to the viewer through the design context: zoom steps the camera along its
 * own view direction, pan and rotate toggle the orbit controls' two modes, and
 * fullscreen is the component the page already had. A control that cannot act is not
 * drawn, which is the owner's rule for the whole site.
 */
import { useDesign } from './DesignProvider';
import { StageFullscreen } from '@/components/StageFullscreen';

export type StageToolsLabels = {
  group: string;
  zoomIn: string;
  zoomOut: string;
  pan: string;
  rotate: string;
  fullscreen: string;
};

function Icon({ path, size = 16 }: { path: string; size?: number }) {
  return (
    <svg
      className="ico studio-ico"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}

export default function StageTools({ labels }: { labels: StageToolsLabels }) {
  const { sendCommand } = useDesign();
  return (
    <div className="studio-tools" role="group" aria-label={labels.group}>
      <span className="studio-zoom">
        <button
          type="button"
          className="studio-tool"
          aria-label={labels.zoomIn}
          onClick={() => sendCommand({ kind: 'zoom', step: 1 })}
        >
          <Icon path="M12 5v14M5 12h14" />
        </button>
        <button
          type="button"
          className="studio-tool"
          aria-label={labels.zoomOut}
          onClick={() => sendCommand({ kind: 'zoom', step: -1 })}
        >
          <Icon path="M5 12h14" />
        </button>
      </span>
      <button
        type="button"
        className="studio-tool studio-tool-single"
        aria-label={labels.pan}
        onClick={() => sendCommand({ kind: 'toggle-pan' })}
      >
        <Icon path="M12 3v18M3 12h18m-6-6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
      </button>
      <button
        type="button"
        className="studio-tool studio-tool-single"
        aria-label={labels.rotate}
        onClick={() => sendCommand({ kind: 'toggle-rotate' })}
      >
        <Icon path="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5" />
      </button>
      <StageFullscreen label={labels.fullscreen} />
    </div>
  );
}
