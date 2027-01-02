'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

/**
 * The one approved confirmation dialog (design 37), replacing window.confirm
 * everywhere: a centred card over a dimmed backdrop, an icon orb, the plain
 * question, and cancel/confirm buttons. Escape and backdrop cancel; focus
 * starts on cancel (the safe choice) and returns to the opener on close.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title?: string;
  body: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const v = useTranslations('vision');
  const cancelRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (openerRef.current instanceof HTMLElement) openerRef.current.focus();
    };
  }, [open, onCancel]);

  if (!open) return null;
  return (
    <div
      className="vv-dialog-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div
        className="vv-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="vv-dialog-title"
        aria-describedby="vv-dialog-body"
      >
        <span className={danger ? 'vv-dialog-orb is-danger' : 'vv-dialog-orb'} aria-hidden="true">
          <svg
            width="26"
            height="26"
            className="vv-ico vv-ico-lg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M12 4.5 21 20H3z" />
            <path d="M12 10v4.2" />
            <path d="M12 17.2h.01" />
          </svg>
        </span>
        <h2 id="vv-dialog-title">{title ?? v('visualConfirmTitle')}</h2>
        <p id="vv-dialog-body">{body}</p>
        <div className="vv-dialog-actions">
          <button
            ref={cancelRef}
            type="button"
            className="btn ghost"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel ?? v('visualCancel')}
          </button>
          <button
            type="button"
            className={danger ? 'btn vv-btn-danger' : 'btn primary'}
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel ?? v('visualConfirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Promise form of the dialog: `if (!(await requestConfirm(body))) return;`
 *  replacing window.confirm without restructuring the caller's flow. Render
 *  the returned element once in the component. */
export function useConfirmDialog() {
  const [pending, setPending] = useState<{
    body: string;
    resolve: (ok: boolean) => void;
  } | null>(null);
  const requestConfirm = useCallback(
    (body: string) =>
      new Promise<boolean>((resolve) => {
        setPending((current) => {
          current?.resolve(false);
          return { body, resolve };
        });
      }),
    [],
  );
  const settle = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };
  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      body={pending?.body ?? ''}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
    />
  );
  return { requestConfirm, dialog };
}
