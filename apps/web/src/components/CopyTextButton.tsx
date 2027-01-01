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
  return (
    <>
      <button
        type="button"
        className="btn ghost"
        onClick={() => {
          void navigator.clipboard
            ?.writeText(text)
            .then(() => setCopied(true))
            .catch(() => setCopied(false));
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
    </>
  );
}
