'use client';

/**
 * Saving the design (WP7).
 *
 * It saves in this browser, and it says so. There is no account garage yet: the
 * server-side table (designs_3d) arrives with WP4, so a button that claimed "saved to
 * your garage" would be the exact kind of honest-UI failure the owner called out.
 */
import { useDesign } from './DesignProvider';

export type SaveDesignLabels = {
  label: string;
  saved: string;
  failed: string;
  reset: string;
  localNote: string;
  restoreNote: string;
};

export default function SaveDesignButton({ labels }: { labels: SaveDesignLabels }) {
  const { save, saveState, reset, restoreErrors, restored } = useDesign();

  return (
    <div className="studio3d-save">
      <button type="button" className="studio-btn studio-btn-solid" onClick={save}>
        {saveState === 'saved' ? labels.saved : labels.label}
      </button>
      <button type="button" className="studio-btn" onClick={reset}>
        {labels.reset}
      </button>
      <p className="studio3d-note">{labels.localNote}</p>
      {saveState === 'failed' && (
        <p className="studio3d-note studio3d-status-error" role="status">
          {labels.failed}
        </p>
      )}
      {restored && restoreErrors.length > 0 && (
        <p className="studio3d-note" role="status">
          {labels.restoreNote}
        </p>
      )}
    </div>
  );
}
