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
export function OfflineNotice({
  message,
  onlineMessage,
  retryLabel,
  dismissLabel,
}: {
  message: string;
  onlineMessage: string;
  retryLabel: string;
  dismissLabel: string;
}) {
  const [offline, setOffline] = useState(false);
  /* The bar used to vanish the moment the connection returned, so its
     retry button was disabled in the only state where it showed and
     gone in the state where it could work — a dead button by
     construction. It now stays after reconnect, offering the reload,
     until the reader dismisses it. */
  const [backOnline, setBackOnline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    const onOffline = () => {
      setOffline(true);
      setBackOnline(false);
    };
    const onOnline = () => {
      setOffline(false);
      setBackOnline(true);
    };
    update();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return (
    <div className="offline-bar" role="status" aria-live="polite" hidden={!offline && !backOnline}>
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
      <span>{offline ? message : onlineMessage}</span>
      <button
        type="button"
        disabled={offline}
        onClick={() => {
          if (navigator.onLine) window.location.reload();
        }}
      >
        {retryLabel}
      </button>
      {!offline ? (
        <button type="button" onClick={() => setBackOnline(false)}>
          {dismissLabel}
        </button>
      ) : null}
    </div>
  );
}
