'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

/** Share the current page: native share sheet where available, else copy
 *  the link and say so. Never a decorative button. */
export function ShareButton({ title }: { title?: string }) {
  const t = useTranslations('ui');
  const [copied, setCopied] = useState(false);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: title ?? 'VISION', url });
        return;
      }
      throw new Error('no-share');
    } catch (error) {
      /* Cancelling the native sheet is a choice, not a failure: do not
         force-copy the link the user just declined to share. */
      if (error instanceof DOMException && error.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setFallbackUrl(null);
      } catch {
        /* No clipboard (insecure context / denied permission): show the
           link itself instead of failing silently like a dead button. */
        setCopied(false);
        setFallbackUrl(url);
      }
    }
  }
  return (
    <>
      <button type="button" className="btn" onClick={share}>
        {t('share')}
      </button>
      {copied ? (
        <span role="status" aria-live="polite">
          {' '}
          {t('shareCopied')}
        </span>
      ) : null}
      {fallbackUrl ? (
        <span role="status" aria-live="polite" dir="ltr">
          {' '}
          {fallbackUrl}
        </span>
      ) : null}
    </>
  );
}
