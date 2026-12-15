'use client';

import { useEffect } from 'react';

/**
 * Registers the site service worker (WP38).
 *
 * Registration is deliberately late and small. It waits for the window `load`
 * event, so it costs nothing on the critical path and adds no request while the
 * page is still painting, and it runs only in a production build: in `next dev`
 * the worker would sit between the browser and the dev server and serve a stale
 * shell from a cache nobody rebuilt.
 *
 * The component renders nothing, so the markup is identical with and without it
 * and the server HTML needs no client counterpart.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        /* offline support is best-effort: a failed registration never breaks the page */
      });
    };

    if (document.readyState === 'complete') {
      register();
      return;
    }
    window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);

  return null;
}
