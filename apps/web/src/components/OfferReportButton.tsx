'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import {
  OFFER_REPORT_CATEGORIES,
  OFFER_REPORT_REASON_MAX,
  buildOfferReportPayload,
  isValidOfferReportReason,
  offerReportErrorKey,
  type OfferReportCategory,
  type OfferReportErrorKey,
} from '@/lib/offer-report';

/**
 * The strings this form renders, resolved on the server by the offer page.
 * Passing labels instead of calling useTranslations keeps the next-intl
 * client runtime out of this route's first-load JS: measured at d4e10384,
 * the offer page was 120 kB with it and 107 kB without, against a
 * 106 kB baseline + 8 kB allowance (bundle budget gate).
 */
export interface OfferReportLabels {
  actionBusy: string;
  button: string;
  title: string;
  lead: string;
  category: string;
  categoryPlaceholder: string;
  categories: Record<OfferReportCategory, string>;
  reason: string;
  reasonPlaceholder: string;
  reasonHint: string;
  submit: string;
  cancel: string;
  sent: string;
  loginCta: string;
  errors: Record<OfferReportErrorKey, string>;
}

/**
 * Buyer report on a published dealer offer (الإبلاغ عن العرض).
 *
 * The offer page only renders for a published, unexpired offer, so the
 * button is always offered; the API still decides the rest — sign-in
 * required, never your own offer, one open report per buyer — and each
 * refusal gets its own message instead of a generic failure. A sent report
 * (or one already on file) closes the form for good: there is nothing more
 * for this buyer to do here.
 */
export function OfferReportButton({
  offerId,
  locale,
  labels,
}: {
  offerId: string;
  locale: string;
  labels: OfferReportLabels;
}) {
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<'sent' | 'already' | null>(null);
  const [error, setError] = useState<OfferReportErrorKey | null>(null);

  const payload = buildOfferReportPayload(category, reason);
  const reasonTooShort = reason.trim().length > 0 && !isValidOfferReportReason(reason);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!payload || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/part-offers/offer/${encodeURIComponent(offerId)}/report`, {
        method: 'POST',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setDone('sent');
        setOpen(false);
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { code?: string };
      const key = offerReportErrorKey(res.status, body.code);
      if (key === 'alreadyReported') {
        setDone('already');
        setOpen(false);
        return;
      }
      setError(key);
    } catch {
      setError('generic');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="offer-report" aria-label={labels.title}>
        <p role="status" aria-live="polite">
          {done === 'sent' ? labels.sent : labels.errors.alreadyReported}
        </p>
      </section>
    );
  }

  return (
    <section className="offer-report" aria-label={labels.title}>
      <button
        type="button"
        className="btn ghost"
        aria-expanded={open}
        aria-controls={formId}
        disabled={busy}
        onClick={() => {
          /* Closing mid-send would hide the outcome of a report that is
             already on its way; the form stays until it answers. */
          if (busy) return;
          setOpen(!open);
          setError(null);
        }}
      >
        {labels.button}
      </button>
      {open ? (
        <form id={formId} className="offer-report-form" onSubmit={(e) => void submit(e)}>
          <h2>{labels.title}</h2>
          <p>{labels.lead}</p>
          {error ? (
            <p role="alert" aria-live="assertive">
              {labels.errors[error]}{' '}
              {error === 'login' ? (
                <Link
                  href={`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/parts/offers/${offerId}`)}`}
                >
                  {labels.loginCta}
                </Link>
              ) : null}
            </p>
          ) : null}
          <label htmlFor={`${formId}-category`}>{labels.category}</label>
          <select
            id={`${formId}-category`}
            value={category}
            required
            disabled={busy}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">{labels.categoryPlaceholder}</option>
            {OFFER_REPORT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {labels.categories[c]}
              </option>
            ))}
          </select>
          <label htmlFor={`${formId}-reason`}>{labels.reason}</label>
          <textarea
            id={`${formId}-reason`}
            value={reason}
            required
            disabled={busy}
            rows={4}
            maxLength={OFFER_REPORT_REASON_MAX}
            placeholder={labels.reasonPlaceholder}
            aria-invalid={reasonTooShort || undefined}
            aria-describedby={`${formId}-hint`}
            onChange={(e) => setReason(e.target.value)}
          />
          <p id={`${formId}-hint`} className="offer-report-hint">
            {labels.reasonHint}
          </p>
          <div className="offer-report-actions">
            <button type="submit" className="btn primary" disabled={!payload || busy}>
              {busy ? labels.actionBusy : labels.submit}
            </button>
            <button
              type="button"
              className="btn ghost"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
            >
              {labels.cancel}
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
