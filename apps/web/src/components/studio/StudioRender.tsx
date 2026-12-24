'use client';

/**
 * The render export.
 *
 * The button asks the viewer for one frame at the render settings' pixel ratio and
 * hands back a PNG. What the visitor downloads is the picture on the screen, taken
 * with the same scene, camera and lighting: no second renderer, no upscaler, and no
 * claim of a quality the viewer does not have.
 */
export default function StudioRender({
  title,
  label,
  busyLabel,
  downloadLabel,
  errorLabel,
  imageUrl,
  busy,
  error,
  onRender,
  fileName,
}: {
  title: string;
  label: string;
  busyLabel: string;
  downloadLabel: string;
  errorLabel: string;
  imageUrl: string | null;
  busy: boolean;
  error: string | null;
  onRender: () => void;
  fileName: string;
}) {
  return (
    <section className="studio-build-render" aria-label={title}>
      <h2 className="studio-build-title">{title}</h2>
      <button
        type="button"
        className="studio-build-action"
        onClick={onRender}
        disabled={busy}
        data-render="1"
        aria-busy={busy}
      >
        {busy ? busyLabel : label}
      </button>
      {error ? (
        <p className="studio-build-error" role="alert" data-render-error="1">
          {errorLabel}
        </p>
      ) : null}
      {imageUrl ? (
        <div className="studio-build-render-result" data-render-result="1">
          <img className="studio-build-render-image" src={imageUrl} alt={title} />
          <a className="studio-build-action" href={imageUrl} download={fileName}>
            {downloadLabel}
          </a>
        </div>
      ) : null}
    </section>
  );
}
