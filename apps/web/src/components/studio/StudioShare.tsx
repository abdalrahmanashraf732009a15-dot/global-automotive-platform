'use client';

/**
 * Save and share.
 *
 * A design is a link, not a row: the studio has no account, and the link carries the
 * whole design. Saving keeps the same token in this browser's storage so a visitor can
 * come back to it, and the count is shown so "saved" is never a silent no-op.
 */
export default function StudioShare({
  title,
  saveLabel,
  savedLabel,
  shareLabel,
  copiedLabel,
  saveCountLabel,
  saveCount,
  saveNotice,
  copied,
  onSave,
  onShare,
}: {
  title: string;
  saveLabel: string;
  savedLabel: string;
  shareLabel: string;
  copiedLabel: string;
  saveCountLabel: string;
  saveCount: number;
  /** Why the last save was refused (limit/storage), or null when it saved. */
  saveNotice?: string | null;
  copied: boolean;
  onSave: () => void;
  onShare: () => void;
}) {
  return (
    <section className="studio-build-share" aria-label={title}>
      <h2 className="studio-build-title">{title}</h2>
      <div className="studio-build-share-actions">
        <button type="button" className="studio-build-action" onClick={onSave} data-save="1">
          {saveLabel}
        </button>
        <button type="button" className="studio-build-action" onClick={onShare} data-share="1">
          {shareLabel}
        </button>
      </div>
      <p className="studio-build-hint" data-save-count={saveCount}>
        {saveCountLabel}
      </p>
      {saveNotice ? (
        <p className="studio-build-error" role="alert" data-save-notice="1">
          {saveNotice}
        </p>
      ) : null}
      <p className="studio-build-hint" role="status" data-copied={copied ? '1' : '0'}>
        {copied ? copiedLabel : savedLabel}
      </p>
    </section>
  );
}
