'use client';

import { useState } from 'react';

/** Copy a stated value (an address) and say so; never a decorative button. */
export function CopyTextButton({
  text,
  label,
  copiedLabel,
}: {
  text: string;
  label: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn ghost"
        onClick={() => {
          if (!navigator.clipboard?.writeText) {
            setFallback(true);
            return;
          }
          void navigator.clipboard
            .writeText(text)
            .then(() => {
              setCopied(true);
              setFallback(false);
            })
            .catch(() => {
              setCopied(false);
              setFallback(true);
            });
        }}
      >
        {label}
      </button>
      {copied ? (
        <span role="status" aria-live="polite">
          {' '}
          {copiedLabel}
        </span>
      ) : null}
      {fallback ? (
        <span role="status" aria-live="polite" dir="auto">
          {' '}
          {text}
        </span>
      ) : null}
    </>
  );
}
