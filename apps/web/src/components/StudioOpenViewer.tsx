'use client';

/* The play button on the studio poster.
 *
 * The stage is a still for every visitor and the viewer is a separate chunk; this is the
 * one control that asks for it. It announces rather than importing the viewer itself, so
 * the page keeps shipping the same bundle until someone actually presses it. */
export default function StudioOpenViewer({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="studio-play"
      onClick={() => window.dispatchEvent(new CustomEvent('gap:open-viewer'))}
    >
      <span className="studio-play-ico" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
          <path d="M8 5.5v13l11-6.5z" />
        </svg>
      </span>
      {label}
    </button>
  );
}
