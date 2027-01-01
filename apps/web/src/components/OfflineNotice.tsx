'use client';

import { useEffect, useState } from 'react';

/**
 * The no-internet state for the whole site.
 *
 * The site is server-rendered, so a page that is already on screen keeps working
 * offline; what breaks is anything that needs the network (a navigation, a
 * fetch). A fixed band says so in the reader's language instead of letting the
 * browser's own offline page appear out of nowhere.
 *
 * It starts hidden and only reads navigator.onLine after mount, so the server
 * HTML and the first client render agree.
 */
export function OfflineNotice({ message, retryLabel }: { message: string; retryLabel: string }) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  return (
    <div className="offline-bar" role="status" aria-live="polite" hidden={!offline}>
      <svg
        className="icon icon-18"
        viewBox="0 0 24 24"
        width={18}
        height={18}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M4 8.5a12 12 0 0 1 16 0" />
        <path d="M7 12a8 8 0 0 1 10 0" />
        <path d="M10 15.5a4 4 0 0 1 4 0" />
        <path d="M3 3l18 18" />
      </svg>
      <span>{message}</span>
      <button
        type="button"
        disabled={offline}
        onClick={() => {
          if (navigator.onLine) window.location.reload();
        }}
      >
        {retryLabel}
      </button>
    </div>
  );
}
