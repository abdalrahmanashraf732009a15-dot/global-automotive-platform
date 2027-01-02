'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Alert, Badge, Button, Modal, Skeleton, TextField } from '@gap/ui';
import { photoDisplayUrl } from '@/lib/photo-url';
import { onSessionLost } from '@/components/session-state';

interface Item {
  type: 'post' | 'comment';
  id: string;
  author_id: string;
  title: string | null;
  body: string | null;
  image_url: string | null;
  report_count: number;
  status: string;
  created_at: string;
  spam_score?: number | null;
  spam_reasons?: string[] | null;
  updated_at?: string | null;
}

interface Report {
  id: string;
  post_id: string;
  reporter_id: string;
  reason: string;
  status: string;
  resolution_reason: string | null;
  resolution_comment: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  post_title: string | null;
  post_body: string | null;
  post_image_url: string | null;
  post_author_id: string;
  reporter_name?: string | null;
  reporter_handle?: string | null;
  post_author_name?: string | null;
  post_author_handle?: string | null;
  resolved_by_name?: string | null;
  resolved_by_handle?: string | null;
  post_status: string;
  created_at: string;
}

type Action =
  | { kind: 'item'; item: Item; next: string }
  | { kind: 'report'; report: Report; next: 'resolved' | 'dismissed' };

const STATUSES = ['published', 'hidden', 'removed'] as const;
/* Design 16: a moderator reads people, not raw UUIDs — profile name and
   handle when the profile carries them, the id only as fallback. */
function personLabel(
  name: string | null | undefined,
  handle: string | null | undefined,
  id: string,
): string {
  const who = [name?.trim(), handle?.trim() ? `@${handle.trim()}` : ''].filter(Boolean).join(' ');
  return who || id;
}
/* held is a filterable queue state (pre-moderation) but never a target a
   moderator moves an item into, so it is not part of STATUSES. */
const FILTER_STATUSES = ['held', ...STATUSES] as const;
const KNOWN_STATUSES: readonly string[] = FILTER_STATUSES;
const REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;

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

export function ModerationAdmin() {
  const t = useTranslations('admin.moderation' as never);
  const tc = useTranslations('admin.common' as never);
  const locale = useLocale();
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; items: Item[] } | null>(null);
  const [error, setError] = useState<'load' | 'forbidden' | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [detail, setDetail] = useState<Item | null>(null);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [reportsPage, setReportsPage] = useState(1);
  const [reportsStatus, setReportsStatus] = useState<(typeof REPORT_STATUSES)[number]>('open');
  const [copiedReportId, setCopiedReportId] = useState<string | null>(null);
  const [reportsTotal, setReportsTotal] = useState(0);
  const [reportDetail, setReportDetail] = useState<Report | null>(null);
  const [reportsError, setReportsError] = useState(false);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /* Sequence guards: a slow older response must not overwrite the
     filter/page the moderator just chose. */
  const loadSeq = useRef(0);
  const reportsSeq = useRef(0);

  /* Queue rows name people and carry their content: sign-out or a lost
     session (here or in another tab) clears both queues, any open
     detail/action, and lands on the forbidden state. Bumping both
     sequence guards keeps an in-flight load from resurrecting them. */
  useEffect(
    () =>
      onSessionLost(() => {
        loadSeq.current++;
        reportsSeq.current++;
        setData(null);
        setReports(null);
        setReportsTotal(0);
        setReportsError(true);
        setDetail(null);
        setReportDetail(null);
        setAction(null);
        setReason('');
        setActionError(null);
        setCopiedReportId(null);
        setBusy(false);
        setError('forbidden');
      }),
    [],
  );
  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setError(null);
    const q = new URLSearchParams({ page: String(page), pageSize: '25' });
    if (type) q.set('type', type);
    if (status) q.set('status', status);
    try {
      const res = await api(`moderation/items?${q}`);
      if (seq !== loadSeq.current) return;
      if (res.status === 401 || res.status === 403) return setError('forbidden');
      if (!res.ok) return setError('load');
      const body = (await res.json()) as { total: number; items: Item[] };
      /* Closing the last item on a later page steps back instead of
         stranding the moderator on an empty page (same as offer reports). */
      if (body.items.length === 0 && body.total > 0 && page > 1) {
        setPage(page - 1);
        return;
      }
      setData(body);
    } catch {
      if (seq !== loadSeq.current) return;
      /* A network failure is a load error with a retry, not a skeleton
         that spins forever on an unhandled rejection. */
      setError('load');
    }
  }, [page, type, status]);

  const loadReports = useCallback(async () => {
    const seq = ++reportsSeq.current;
    try {
      /* Reports past the first 25 must stay reachable: the API already
         pages and returns total, the queue just has to ask. */
      const res = await api(
        `moderation/reports?status=${reportsStatus}&page=${reportsPage}&pageSize=25`,
      );
      if (seq !== reportsSeq.current) return;
      if (res.ok) {
        const body = (await res.json()) as { items: Report[]; total: number };
        if (body.items.length === 0 && body.total > 0 && reportsPage > 1) {
          setReportsPage(reportsPage - 1);
          return;
        }
        setReports(body.items);
        setReportsTotal(body.total);
        setReportsError(false);
      } else {
        /* A failed load is not an empty queue: keep the error visible
           with a retry instead of reading as «no reports». */
        setReports(null);
        setReportsError(true);
      }
    } catch {
      if (seq !== reportsSeq.current) return;
      setReports(null);
      setReportsError(true);
    }
  }, [reportsPage, reportsStatus]);

  useEffect(() => {
    void load();
    void loadReports();
  }, [load, loadReports]);

  const apply = async () => {
    // Content actions keep a required reason; a report resolution comment
    // is optional (reviewer decision) and blank sends no comment at all.
    if (!action || (action.kind === 'item' && reason.trim().length < 3)) return;
    setBusy(true);
    setActionError(null);
    try {
      const res =
        action.kind === 'item'
          ? await api(`moderation/items/${action.item.type}/${action.item.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ status: action.next, reason: reason.trim() }),
            })
          : await api(`moderation/reports/${action.report.id}`, {
              method: 'PATCH',
              body: JSON.stringify({
                action: action.next,
                ...(reason.trim() ? { comment: reason.trim() } : {}),
              }),
            });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { code?: string };
        setActionError(
          body.code === 'INVALID_TRANSITION'
            ? t('errors.transition' as never)
            : t('errors.save' as never),
        );
        return;
      }
      setAction(null);
      setReason('');
      await load();
      await loadReports();
    } catch {
      setActionError(t('errors.save' as never));
    } finally {
      setBusy(false);
    }
  };

  const nextStates = (current: string) =>
    STATUSES.filter((s) => s !== current && current !== 'removed');

  /* The content queue failing (or the session expiring) must not hide
     the reports queue below it: each section carries its own state. */
  return (
    <>
      {error === 'forbidden' ? (
        <Alert tone="error">{t('errors.forbidden' as never)}</Alert>
      ) : error === 'load' ? (
        <Alert tone="error">
          {t('errors.load' as never)}{' '}
          <Button variant="secondary" onClick={() => void load()}>
            {t('retry' as never)}
          </Button>
        </Alert>
      ) : !data ? (
        <Skeleton lines={5} label={t('loading' as never)} />
      ) : (
        <>
          <div className="admin-toolbar">
            <label>
              {t('filterType' as never)}{' '}
              <select
                value={type}
                onChange={(e) => {
                  setPage(1);
                  setType(e.target.value);
                }}
              >
                <option value="">{t('allTypes' as never)}</option>
                <option value="post">{t('typePost' as never)}</option>
                <option value="comment">{t('typeComment' as never)}</option>
              </select>
            </label>
            <label>
              {t('filterStatus' as never)}{' '}
              <select
                value={status}
                onChange={(e) => {
                  setPage(1);
                  setStatus(e.target.value);
                }}
              >
                <option value="">{t('allStatuses' as never)}</option>
                {FILTER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`status.${s}` as never)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {data.items.length === 0 ? (
            <p>{t('empty' as never)}</p>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('colType' as never)}</th>
                  <th>{t('colContent' as never)}</th>
                  <th>{t('colStatus' as never)}</th>
                  <th>{t('colReports' as never)}</th>
                  <th>{t('colCreated' as never)}</th>
                  <th>{t('colActions' as never)}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((i) => (
                  <tr key={`${i.type}-${i.id}`}>
                    <td>
                      {i.type === 'post' ? t('typePost' as never) : t('typeComment' as never)}
                    </td>
                    <td>
                      {i.image_url ? (
                        <img src={photoDisplayUrl(i.image_url)} alt="" width={48} height={48} />
                      ) : null}{' '}
                      {i.title ?? i.body?.slice(0, 80)}
                    </td>
                    <td>
                      <Badge tone={i.status === 'published' ? 'verified' : 'warning'}>
                        {KNOWN_STATUSES.includes(i.status)
                          ? t(`status.${i.status}` as never)
                          : i.status}
                      </Badge>
                    </td>
                    <td>
                      {i.report_count > 0 ? (
                        <Badge tone="warning">{i.report_count}</Badge>
                      ) : (
                        i.report_count
                      )}
                    </td>
                    <td>
                      {new Date(i.created_at).toLocaleDateString(
                        locale === 'ar' ? 'ar-EG' : 'en-GB',
                      )}
                    </td>
                    <td className="admin-row-actions">
                      <Button
                        variant="secondary"
                        aria-label={`${t('details' as never)}: ${i.title ?? i.body?.slice(0, 60) ?? i.id}`}
                        onClick={() => setDetail(i)}
                      >
                        {t('details' as never)}
                      </Button>{' '}
                      <a
                        className="gap-btn"
                        data-variant="secondary"
                        href={`/${locale}/admin/penalties?userId=${i.author_id}`}
                      >
                        {t('penalizeAuthor' as never)}
                      </a>
                      {nextStates(i.status).map((next) => (
                        <Button
                          key={next}
                          variant="secondary"
                          onClick={() => {
                            setAction({ kind: 'item', item: i, next });
                            setReason('');
                            setActionError(null);
                          }}
                        >
                          {t(`action.${next}` as never)}
                        </Button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="admin-pager">
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              {t('prev' as never)}
            </Button>
            <span>
              {page} / {Math.max(1, Math.ceil(data.total / 25))}
            </span>
            <Button
              variant="secondary"
              disabled={page * 25 >= data.total}
              onClick={() => setPage(page + 1)}
            >
              {t('next' as never)}
            </Button>
          </div>
        </>
      )}

      <h2>{t('reportsTitle' as never)}</h2>
      <div className="admin-toolbar">
        <label>
          {t('reportFilterStatus' as never)}{' '}
          <select
            value={reportsStatus}
            onChange={(e) => {
              setReportsPage(1);
              setReportDetail(null);
              setReportsStatus(e.target.value as (typeof REPORT_STATUSES)[number]);
            }}
          >
            {REPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`reportStatus.${s}` as never)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {reportsError ? (
        <p role="alert">
          {t('reportsError' as never)}{' '}
          <Button variant="secondary" onClick={() => void loadReports()}>
            {t('retry' as never)}
          </Button>
        </p>
      ) : reports === null ? (
        <p>{t('reportsLoading' as never)}</p>
      ) : reports.length === 0 ? (
        <p>{t('reportsEmpty' as never)}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t('colReportReason' as never)}</th>
              <th>{t('colReportedPost' as never)}</th>
              <th>{t('colStatus' as never)}</th>
              <th>{t('colCreated' as never)}</th>
              <th>{t('colActions' as never)}</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr key={r.id}>
                <td>{r.reason}</td>
                <td>{r.post_title ?? r.post_id}</td>
                <td>
                  <Badge tone={r.status === 'open' ? 'warning' : 'verified'}>
                    {REPORT_STATUSES.includes(r.status as (typeof REPORT_STATUSES)[number])
                      ? t(`reportStatus.${r.status}` as never)
                      : r.status}
                  </Badge>{' '}
                  <span>
                    {KNOWN_STATUSES.includes(r.post_status)
                      ? t(`status.${r.post_status}` as never)
                      : r.post_status}
                  </span>
                </td>
                <td>
                  {new Date(r.created_at).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB')}
                </td>
                <td>
                  <Button
                    variant="secondary"
                    aria-label={`${t('details' as never)}: ${r.post_title ?? r.post_id}`}
                    onClick={() => setReportDetail(r)}
                  >
                    {t('details' as never)}
                  </Button>{' '}
                  {r.status === 'open'
                    ? (['resolved', 'dismissed'] as const).map((next) => (
                        <Button
                          key={next}
                          variant="secondary"
                          onClick={() => {
                            setAction({ kind: 'report', report: r, next });
                            setReason('');
                            setActionError(null);
                          }}
                        >
                          {t(`reportAction.${next}` as never)}
                        </Button>
                      ))
                    : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {reports !== null && reportsTotal > 25 ? (
        <div className="admin-pager">
          <Button
            variant="secondary"
            disabled={reportsPage <= 1}
            onClick={() => setReportsPage(reportsPage - 1)}
          >
            {t('prev' as never)}
          </Button>
          <span>
            {reportsPage} / {Math.max(1, Math.ceil(reportsTotal / 25))}
          </span>
          <Button
            variant="secondary"
            disabled={reportsPage * 25 >= reportsTotal}
            onClick={() => setReportsPage(reportsPage + 1)}
          >
            {t('next' as never)}
          </Button>
        </div>
      ) : null}

      <Modal
        closeLabel={tc('close' as never)}
        open={!!reportDetail}
        title={t('details' as never)}
        onClose={() => setReportDetail(null)}
      >
        {reportDetail ? (
          <div>
            <p>
              {t('reportNumber' as never)}: <span dir="ltr">{reportDetail.id}</span>{' '}
              <Button
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(reportDetail.id)
                    .then(() => setCopiedReportId(reportDetail.id))
                    .catch(() => setCopiedReportId(null));
                }}
              >
                {copiedReportId === reportDetail.id
                  ? t('copied' as never)
                  : t('copyReportNumber' as never)}
              </Button>
            </p>
            <p>
              {t('reportFilterStatus' as never)}:{' '}
              {REPORT_STATUSES.includes(reportDetail.status as (typeof REPORT_STATUSES)[number])
                ? t(`reportStatus.${reportDetail.status}` as never)
                : reportDetail.status}
            </p>
            <p>
              {t('colReportReason' as never)}: {reportDetail.reason}
            </p>
            <p>
              {t('colReportedPost' as never)}:{' '}
              {reportDetail.post_title ?? <span dir="ltr">{reportDetail.post_id}</span>}
            </p>
            {/* Design 16: the report row itself carries the reported post, so
                detail never depends on that post also being in the loaded
                moderation-items page. */}
            {reportDetail.post_image_url ? (
              <img
                src={photoDisplayUrl(reportDetail.post_image_url)}
                alt=""
                style={{ maxWidth: '100%' }}
              />
            ) : null}
            {reportDetail.post_body ? (
              <p style={{ whiteSpace: 'pre-wrap' }}>{reportDetail.post_body}</p>
            ) : null}
            <p>
              {t('author' as never)}:{' '}
              <span dir="auto">
                {personLabel(
                  reportDetail.post_author_name,
                  reportDetail.post_author_handle,
                  reportDetail.post_author_id,
                )}
              </span>
            </p>
            <p>
              {t('reporter' as never)}:{' '}
              <span dir="auto">
                {personLabel(
                  reportDetail.reporter_name,
                  reportDetail.reporter_handle,
                  reportDetail.reporter_id,
                )}
              </span>
            </p>
            <p>
              {t('colStatus' as never)}:{' '}
              {KNOWN_STATUSES.includes(reportDetail.post_status)
                ? t(`status.${reportDetail.post_status}` as never)
                : reportDetail.post_status}{' '}
              ·{' '}
              {new Date(reportDetail.created_at).toLocaleString(
                locale === 'ar' ? 'ar-EG' : 'en-GB',
              )}
            </p>
            {reportDetail.resolved_at ||
            reportDetail.resolution_reason ||
            reportDetail.resolution_comment ||
            reportDetail.resolved_by ? (
              <p>
                {t('resolution' as never)}:{' '}
                {reportDetail.resolution_reason &&
                ['resolved', 'dismissed', 'open'].includes(reportDetail.resolution_reason)
                  ? t(`reportStatus.${reportDetail.resolution_reason}` as never)
                  : (reportDetail.resolution_reason ??
                    t(`reportStatus.${reportDetail.status}` as never))}
                {reportDetail.resolved_by ? (
                  <>
                    {' · '}
                    {t('resolvedBy' as never)}:{' '}
                    <span dir="auto">
                      {personLabel(
                        reportDetail.resolved_by_name,
                        reportDetail.resolved_by_handle,
                        reportDetail.resolved_by,
                      )}
                    </span>
                  </>
                ) : null}
                {reportDetail.resolved_at ? (
                  <>
                    {' · '}
                    {t('resolvedAt' as never)}:{' '}
                    {new Date(reportDetail.resolved_at).toLocaleString(
                      locale === 'ar' ? 'ar-EG' : 'en-GB',
                    )}
                  </>
                ) : null}
                {reportDetail.resolution_comment ? (
                  <>
                    <br />
                    {t('reportComment' as never)}: {reportDetail.resolution_comment}
                  </>
                ) : null}
              </p>
            ) : null}
            <p>
              <a
                className="gap-btn"
                data-variant="secondary"
                href={`/${locale}/community/${reportDetail.post_id}`}
              >
                {t('openPost' as never)}
              </a>{' '}
              <a
                className="gap-btn"
                data-variant="secondary"
                href={`/${locale}/admin/penalties?userId=${reportDetail.post_author_id}`}
              >
                {t('penalizeAuthor' as never)}
              </a>
            </p>
            {reportDetail.status === 'open'
              ? (['resolved', 'dismissed'] as const).map((next) => (
                  <Button
                    key={next}
                    variant="secondary"
                    onClick={() => {
                      setAction({ kind: 'report', report: reportDetail, next });
                      setReason('');
                      setActionError(null);
                      setReportDetail(null);
                    }}
                  >
                    {t(`reportAction.${next}` as never)}
                  </Button>
                ))
              : null}
          </div>
        ) : null}
      </Modal>
      <Modal
        closeLabel={tc('close' as never)}
        open={!!detail}
        title={t('details' as never)}
        onClose={() => setDetail(null)}
      >
        {detail ? (
          <div>
            {detail.image_url ? (
              <img src={photoDisplayUrl(detail.image_url)} alt="" style={{ maxWidth: '100%' }} />
            ) : null}
            {detail.title ? <h3>{detail.title}</h3> : null}
            {detail.body ? <p style={{ whiteSpace: 'pre-wrap' }}>{detail.body}</p> : null}
            <p>
              {detail.type === 'post' ? t('typePost' as never) : t('typeComment' as never)} ·{' '}
              {KNOWN_STATUSES.includes(detail.status)
                ? t(`status.${detail.status}` as never)
                : detail.status}
            </p>
            <p>
              {t('author' as never)}: <span dir="ltr">{detail.author_id}</span>
            </p>
            <p>
              {t('colReports' as never)}: {detail.report_count} ·{' '}
              {new Date(detail.created_at).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-GB')}
            </p>
            {/* Why pre-moderation held it: the recorded score/reasons, so the
                moderator does not decide blind on a held item. */}
            {detail.spam_score != null || detail.spam_reasons?.length ? (
              <p>
                {t('spamHold' as never)}: {detail.spam_score ?? '—'}
                {detail.spam_reasons?.length
                  ? ` · ${detail.spam_reasons
                      .map((reason) =>
                        t.has(`spamReason.${reason}` as never)
                          ? t(`spamReason.${reason}` as never)
                          : reason,
                      )
                      .join(locale === 'ar' ? '، ' : ', ')}`
                  : ''}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
      <Modal
        closeLabel={tc('close' as never)}
        open={!!action}
        title={
          action
            ? action.kind === 'item'
              ? t(`action.${action.next}` as never)
              : t(`reportAction.${action.next}` as never)
            : ''
        }
        onClose={() => {
          /* Closing mid-request would look like a cancel while the
             action still applies and its result never shows. */
          if (!busy) setAction(null);
        }}
      >
        {action ? (
          <div>
            {actionError ? <Alert tone="error">{actionError}</Alert> : null}
            {/* The moderator confirms against the content itself, not a
                bare action name after the detail modal closed. */}
            {action.kind === 'item' ? (
              <div>
                {action.item.title ? <h3>{action.item.title}</h3> : null}
                {action.item.body ? (
                  <p style={{ whiteSpace: 'pre-wrap' }}>{action.item.body}</p>
                ) : null}
                <p>
                  {t('author' as never)}: <span dir="ltr">{action.item.author_id}</span>
                </p>
              </div>
            ) : (
              <div>
                {action.report.post_title ? <h3>{action.report.post_title}</h3> : null}
                {action.report.post_body ? (
                  <p style={{ whiteSpace: 'pre-wrap' }}>{action.report.post_body}</p>
                ) : null}
                <p>
                  {t('author' as never)}:{' '}
                  <span dir="auto">
                    {personLabel(
                      action.report.post_author_name,
                      action.report.post_author_handle,
                      action.report.post_author_id,
                    )}
                  </span>
                </p>
              </div>
            )}
            <p>
              {action.kind === 'item'
                ? t(
                    `confirmItem${action.next[0].toUpperCase()}${action.next.slice(1)}Body` as never,
                    {
                      type:
                        action.item.type === 'post'
                          ? t('typePost' as never)
                          : t('typeComment' as never),
                      from: KNOWN_STATUSES.includes(action.item.status)
                        ? t(`status.${action.item.status}` as never)
                        : action.item.status,
                    } as never,
                  )
                : t(
                    `confirmReport${action.next === 'resolved' ? 'Resolved' : 'Dismissed'}Body` as never,
                    {
                      author: personLabel(
                        action.report.post_author_name,
                        action.report.post_author_handle,
                        action.report.post_author_id,
                      ),
                    } as never,
                  )}
            </p>
            <p>
              {action.kind === 'item'
                ? t('reasonRequired' as never)
                : t('reportCommentOptional' as never)}
            </p>
            <TextField
              label={action.kind === 'item' ? t('reason' as never) : t('reportComment' as never)}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required={action.kind === 'item'}
              maxLength={500}
            />
            <p className="admin-hint">{reason.length}/500</p>
            <Button
              onClick={() => void apply()}
              disabled={busy || (action.kind === 'item' && reason.trim().length < 3)}
            >
              {action.kind === 'item'
                ? t(
                    'confirmItemButton' as never,
                    {
                      action: t(`action.${action.next}` as never),
                      type:
                        action.item.type === 'post'
                          ? t('typePost' as never)
                          : t('typeComment' as never),
                    } as never,
                  )
                : t(
                    'confirmReportButton' as never,
                    { action: t(`reportAction.${action.next}` as never) } as never,
                  )}
            </Button>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
