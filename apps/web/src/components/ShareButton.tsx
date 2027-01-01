'use client';

import { useState } from 'react';

/**
 * Share the current page: native share sheet where available, else copy
 * the link and say so. Never a decorative button.
 *
 * The strings arrive as server-resolved labels, never useTranslations:
 * calling it here pulled the next-intl client runtime (~12 kB gz) into
 * three otherwise server-only routes (workshops/[id], parts/dealers/[slug],
 * parts/offers/[id]) and pushed all three over their bundle budget -
 * measured 2027-01-01 against the seeded API. Same rule OfferReportButton
 * and CopyTextButton already follow.
 */
export function ShareButton({
  title,
  labels,
}: {
  title?: string;
  labels: { share: string; shareCopied: string };
}) {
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
        {labels.share}
      </button>
      {copied ? (
        <span role="status" aria-live="polite">
          {' '}
          {labels.shareCopied}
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
