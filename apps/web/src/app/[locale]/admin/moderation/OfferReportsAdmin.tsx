'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Alert, Badge, Button, Modal, Skeleton } from '@gap/ui';
import {
  OFFER_REPORT_REASON_MAX,
  OFFER_REPORT_STATUSES,
  buildResolveOfferReportPayload,
  isOfferReportCategory,
  resolveOfferReportErrorKey,
  type OfferReportStatus,
  type ResolveOfferReportErrorKey,
} from '@/lib/offer-report';

/** One row of GET /admin/moderation/offer-reports, offer/dealer context inline. */
interface OfferReport {
  id: string;
  offer_id: string;
  reporter_id: string;
  category: string;
  reason: string;
  status: OfferReportStatus;
  resolved_at: string | null;
  resolved_by: string | null;
  resolution_reason: string | null;
  resolution_comment: string | null;
  created_at: string;
  offer_status: string;
  price_amount: string;
  currency_code: string;
  city: string;
  market_name: string;
  manufacturer: string;
  part_model: string | null;
  dealer_name: string;
  dealer_slug: string | null;
  open_report_count: number;
}

const PAGE_SIZE = 25;
const OFFER_STATUSES = ['draft', 'in_review', 'published', 'sold', 'suspended', 'expired'];

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`/api/admin/${path}`, {
    ...init,
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });
}

/**
 * The part-offer report queue (بلاغات عروض التجار), under the community
 * moderation queue on the same page but loading on its own, so a failure
 * here never blanks the rest of moderation. Oldest open report first (the
 * API's order); resolving may suspend the offer in the same transaction,
 * dismissing never touches it. Closed reports stay readable with their
 * resolution, and offer no further action — a report closes exactly once.
 */
export function OfferReportsAdmin() {
  const t = useTranslations('admin.moderation' as never);
  const tc = useTranslations('admin.common' as never);
  const locale = useLocale();
  const [status, setStatus] = useState<OfferReportStatus>('open');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; items: OfferReport[] } | null>(null);
  const [error, setError] = useState<'load' | 'forbidden' | null>(null);
  const [action, setAction] = useState<{
    report: OfferReport;
    next: 'resolved' | 'dismissed';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [suspendOffer, setSuspendOffer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<ResolveOfferReportErrorKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSeq = useRef(0);
  const load = useCallback(async () => {
    /* Sequence guard like the neighbouring moderation queue: a slow
       earlier response must not paint open reports under the resolved
       filter with resolve/dismiss actions on them. */
    const seq = ++loadSeq.current;
    setError(null);
    try {
      const q = new URLSearchParams({
        status,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      const res = await api(`moderation/offer-reports?${q}`);
      if (seq !== loadSeq.current) return;
      if (res.status === 403 || res.status === 401) return setError('forbidden');
      if (!res.ok) return setError('load');
      const body = (await res.json()) as { total: number; items: OfferReport[] };
      if (seq !== loadSeq.current) return;
      /* Closing the last report on a later page steps back instead of
         stranding the moderator on an empty page. */
      if (body.items.length === 0 && body.total > 0 && page > 1) {
        setPage(page - 1);
        return;
      }
      setData(body);
    } catch {
      if (seq === loadSeq.current) setError('load');
    }
  }, [page, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const apply = async () => {
    if (!action || busy) return;
    const payload = buildResolveOfferReportPayload(action.next, reason, suspendOffer);
    if (!payload) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await api(`moderation/offer-reports/${action.report.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { code?: string };
        const key = resolveOfferReportErrorKey(res.status, body.code);
        setActionError(key);
        /* Another moderator closed it first: refresh behind the modal so
           the queue the moderator returns to is already current. */
        if (key === 'transition' || key === 'notFound') await load();
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { offer_suspended?: boolean };
      setNotice(
        action.next === 'dismissed'
          ? t('offerReports.noticeDismissed' as never)
          : body.offer_suspended
            ? t('offerReports.noticeResolvedSuspended' as never)
            : t('offerReports.noticeResolved' as never),
      );
      setAction(null);
      setReason('');
      setSuspendOffer(false);
      await load();
    } catch {
      setActionError('generic');
    } finally {
      setBusy(false);
    }
  };

  const openAction = (report: OfferReport, next: 'resolved' | 'dismissed') => {
    setAction({ report, next });
    setReason('');
    setSuspendOffer(false);
    setActionError(null);
    setNotice(null);
  };

  const date = (value: string) => new Date(value).toLocaleDateString(locale);
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  return (
    <section aria-label={t('offerReports.title' as never)}>
      <h2>{t('offerReports.title' as never)}</h2>
      <p>{t('offerReports.lead' as never)}</p>
      {notice ? <Alert tone="info">{notice}</Alert> : null}
      <div className="admin-toolbar">
        <label>
          {t('offerReports.filterStatus' as never)}{' '}
          <select
            value={status}
            onChange={(e) => {
              setPage(1);
              setData(null);
              setStatus(e.target.value as OfferReportStatus);
            }}
          >
            {OFFER_REPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`offerReports.status.${s}` as never)}
              </option>
            ))}
          </select>
        </label>
        {data ? (
          <span>{t('offerReports.total' as never, { count: data.total } as never)}</span>
        ) : null}
      </div>

      {error === 'forbidden' ? (
        <Alert tone="error">{t('errors.forbidden' as never)}</Alert>
      ) : error === 'load' ? (
        <>
          <Alert tone="error">{t('offerReports.errors.load' as never)}</Alert>
          <Button variant="secondary" onClick={() => void load()}>
            {t('offerReports.retry' as never)}
          </Button>
        </>
      ) : !data ? (
        <Skeleton lines={4} label={t('offerReports.loading' as never)} />
      ) : data.items.length === 0 ? (
        <p>{t(`offerReports.empty.${status}` as never)}</p>
      ) : (
        <>
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t('offerReports.colCategory' as never)}</th>
                <th>{t('offerReports.colReason' as never)}</th>
                <th>{t('offerReports.colOffer' as never)}</th>
                <th>{t('offerReports.colDealer' as never)}</th>
                <th>{t('offerReports.colOpenReports' as never)}</th>
                <th>{t('colCreated' as never)}</th>
                <th>{t('colActions' as never)}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Badge tone={r.category === 'scam' ? 'warning' : 'neutral'}>
                      {isOfferReportCategory(r.category)
                        ? t(`offerReports.categories.${r.category}` as never)
                        : r.category}
                    </Badge>
                  </td>
                  <td className="admin-cell-wrap">
                    <span dir="auto">{r.reason}</span>
                    <br />
                    <small>
                      {t('offerReports.reporter' as never)}{' '}
                      <span dir="ltr" title={r.reporter_id}>
                        {r.reporter_id.slice(0, 8)}…
                      </span>
                    </small>
                    {r.status !== 'open' ? (
                      <>
                        <br />
                        <small>
                          {t(`offerReports.status.${r.status}` as never)}
                          {r.resolved_at ? ` · ${date(r.resolved_at)}` : ''}
                          {r.resolved_by ? (
                            <>
                              {' · '}
                              {t('resolvedBy' as never)}{' '}
                              <span dir="ltr" title={r.resolved_by}>
                                {r.resolved_by.slice(0, 8)}…
                              </span>
                            </>
                          ) : null}
                          {r.resolution_comment ? (
                            <>
                              {': '}
                              <span dir="auto">{r.resolution_comment}</span>
                            </>
                          ) : null}
                        </small>
                      </>
                    ) : null}
                  </td>
                  <td className="admin-cell-wrap">
                    {/* The market name as buyers know it (بوجيهات، تيل فرامل…),
                        exactly as the definition stores it. */}
                    {r.offer_status === 'published' ? (
                      <Link href={`/${locale}/parts/offers/${r.offer_id}`}>{r.market_name}</Link>
                    ) : (
                      r.market_name
                    )}
                    <br />
                    <small>
                      {r.manufacturer}
                      {r.part_model ? ` · ${r.part_model}` : ''} · {r.price_amount}{' '}
                      {r.currency_code} · {r.city}
                    </small>
                    <br />
                    <Badge tone={r.offer_status === 'published' ? 'verified' : 'warning'}>
                      {OFFER_STATUSES.includes(r.offer_status)
                        ? t(`offerReports.offerStatus.${r.offer_status}` as never)
                        : r.offer_status}
                    </Badge>
                  </td>
                  <td>
                    {r.dealer_slug ? (
                      <Link href={`/${locale}/parts/dealers/${r.dealer_slug}`}>
                        {r.dealer_name}
                      </Link>
                    ) : (
                      r.dealer_name
                    )}
                  </td>
                  <td>
                    {r.open_report_count > 1 ? (
                      <Badge tone="warning">{r.open_report_count}</Badge>
                    ) : (
                      r.open_report_count
                    )}
                  </td>
                  <td>{date(r.created_at)}</td>
                  <td className="admin-row-actions">
                    {r.status === 'open' ? (
                      (['resolved', 'dismissed'] as const).map((next) => (
                        <Button key={next} variant="secondary" onClick={() => openAction(r, next)}>
                          {t(`reportAction.${next}` as never)}
                        </Button>
                      ))
                    ) : (
                      <Badge tone="neutral">{t(`offerReports.status.${r.status}` as never)}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="admin-pager">
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              {t('prev' as never)}
            </Button>
            <span>
              {page} / {pages}
            </span>
            <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              {t('next' as never)}
            </Button>
          </div>
        </>
      )}

      <Modal
        closeLabel={tc('close' as never)}
        open={!!action}
        title={action ? t(`reportAction.${action.next}` as never) : ''}
        onClose={() => {
          if (!busy) setAction(null);
        }}
      >
        {action ? (
          <div className="admin-report-form">
            {actionError ? (
              <Alert tone="error">{t(`offerReports.errors.${actionError}` as never)}</Alert>
            ) : null}
            <p>
              <strong>{action.report.market_name}</strong> · {action.report.dealer_name} —{' '}
              <span dir="auto">{action.report.reason}</span>
            </p>
            <p>
              {t(
                (action.next === 'dismissed'
                  ? 'offerReports.confirmDismissedBody'
                  : suspendOffer
                    ? 'offerReports.confirmResolvedSuspendBody'
                    : 'offerReports.confirmResolvedBody') as never,
                { offer: action.report.market_name, dealer: action.report.dealer_name } as never,
              )}
            </p>
            <p>{t('offerReports.commentOptional' as never)}</p>
            <label htmlFor="offer-report-resolution">
              {t('offerReports.resolutionComment' as never)}
            </label>
            <textarea
              id="offer-report-resolution"
              value={reason}
              rows={3}
              maxLength={OFFER_REPORT_REASON_MAX}
              onChange={(e) => setReason(e.target.value)}
            />
            {action.next === 'resolved' ? (
              <label className="admin-report-check">
                <input
                  type="checkbox"
                  checked={suspendOffer}
                  disabled={
                    action.report.offer_status !== 'published' &&
                    action.report.offer_status !== 'in_review'
                  }
                  onChange={(e) => setSuspendOffer(e.target.checked)}
                />{' '}
                {t('offerReports.suspendOffer' as never)}
                {action.report.offer_status !== 'published' &&
                action.report.offer_status !== 'in_review' ? (
                  <small> {t('offerReports.suspendUnavailable' as never)}</small>
                ) : null}
              </label>
            ) : (
              <p>{t('offerReports.dismissNote' as never)}</p>
            )}
            <Button onClick={() => void apply()} disabled={busy}>
              {busy
                ? t('offerReports.working' as never)
                : t(
                    (action.next === 'dismissed'
                      ? 'offerReports.confirmDismissedButton'
                      : suspendOffer
                        ? 'offerReports.confirmResolvedSuspendButton'
                        : 'offerReports.confirmResolvedButton') as never,
                  )}
            </Button>
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
