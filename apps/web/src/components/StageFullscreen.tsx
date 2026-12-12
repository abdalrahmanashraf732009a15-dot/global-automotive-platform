'use client';

import { useEffect, useState } from 'react';

/**
 * The stage's fullscreen control, the one the reference puts at the end of the
 * tool cluster. It really does go fullscreen on the stage element, and it says
 * which state it is in, so it is a control rather than an icon that looks like
 * one.
 */
export function StageFullscreen({ label }: { label: string }) {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const sync = () => setOn(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  return (
    <button
      type="button"
      className="studio-tool studio-tool-single"
      aria-label={label}
      aria-pressed={on}
      onClick={() => {
        const stage = document.querySelector('.studio-stage');
        if (document.fullscreenElement) {
          void document.exitFullscreen?.().catch(() => {});
        } else {
          void stage?.requestFullscreen?.().catch(() => {});
        }
      }}
    >
      <svg
        className="ico"
        viewBox="0 0 24 24"
        width={16}
        height={16}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {on ? (
          <path d="M9 4H5v4M15 4h4v4M9 20H5v-4M15 20h4v-4" />
        ) : (
          <path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4" />
        )}
      </svg>
    </button>
  );
}
