'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  OFFER_REPORT_CATEGORIES,
  OFFER_REPORT_REASON_MAX,
  buildOfferReportPayload,
  isValidOfferReportReason,
  offerReportErrorKey,
  type OfferReportErrorKey,
} from '@/lib/offer-report';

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
export function OfferReportButton({ offerId, locale }: { offerId: string; locale: string }) {
  const t = useTranslations('partsMarket');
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
      <section className="offer-report" aria-label={t('report.title')}>
        <p role="status" aria-live="polite">
          {done === 'sent' ? t('report.sent') : t('report.errors.alreadyReported')}
        </p>
      </section>
    );
  }

  return (
    <section className="offer-report" aria-label={t('report.title')}>
      <button
        type="button"
        className="btn ghost"
        aria-expanded={open}
        aria-controls={formId}
        onClick={() => {
          setOpen(!open);
          setError(null);
        }}
      >
        {t('report.button')}
      </button>
      {open ? (
        <form id={formId} className="offer-report-form" onSubmit={(e) => void submit(e)}>
          <h2>{t('report.title')}</h2>
          <p>{t('report.lead')}</p>
          {error ? (
            <p role="alert" aria-live="assertive">
              {t(`report.errors.${error}`)}{' '}
              {error === 'login' ? (
                <Link href={`/${locale}/sign-in`}>{t('report.loginCta')}</Link>
              ) : null}
            </p>
          ) : null}
          <label htmlFor={`${formId}-category`}>{t('report.category')}</label>
          <select
            id={`${formId}-category`}
            value={category}
            required
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">{t('report.categoryPlaceholder')}</option>
            {OFFER_REPORT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`report.categories.${c}`)}
              </option>
            ))}
          </select>
          <label htmlFor={`${formId}-reason`}>{t('report.reason')}</label>
          <textarea
            id={`${formId}-reason`}
            value={reason}
            required
            rows={4}
            maxLength={OFFER_REPORT_REASON_MAX}
            placeholder={t('report.reasonPlaceholder')}
            aria-invalid={reasonTooShort || undefined}
            aria-describedby={`${formId}-hint`}
            onChange={(e) => setReason(e.target.value)}
          />
          <p id={`${formId}-hint`} className="offer-report-hint">
            {t('report.reasonHint')}
          </p>
          <div className="offer-report-actions">
            <button type="submit" className="btn primary" disabled={!payload || busy}>
              {busy ? t('actionBusy') : t('report.submit')}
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
              {t('report.cancel')}
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
