'use client';
import { useEffect } from 'react';

/**
 * Registers the measure-page service worker so /studio/measure works offline
 * after its first load (models, HDRI and static chunks are cached). Scoped to
 * the origin; HTML stays network-first so normal pages never serve stale.
 */
export default function SwRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw-measure.js').catch(() => {
        /* offline support is best-effort */
      });
    }
  }, []);
  return null;
}
