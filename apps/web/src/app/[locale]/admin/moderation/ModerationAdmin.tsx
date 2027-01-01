'use client';
import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Alert, Badge, Button, Modal, Skeleton, TextField } from '@gap/ui';
import { photoDisplayUrl } from '@/lib/photo-url';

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
}

interface Report {
  id: string;
  post_id: string;
  reporter_id: string;
  reason: string;
  status: string;
  resolution_reason: string | null;
  resolution_comment: string | null;
  post_title: string | null;
  post_status: string;
  created_at: string;
}

type Action =
  | { kind: 'item'; item: Item; next: string }
  | { kind: 'report'; report: Report; next: 'resolved' | 'dismissed' };

const STATUSES = ['published', 'hidden', 'removed'] as const;
/* held is a filterable queue state (pre-moderation) but never a target a
   moderator moves an item into, so it is not part of STATUSES. */
const FILTER_STATUSES = ['held', ...STATUSES] as const;
const KNOWN_STATUSES: readonly string[] = FILTER_STATUSES;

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
  const [reportsTotal, setReportsTotal] = useState(0);
  const [reportDetail, setReportDetail] = useState<Report | null>(null);
  const [reportsError, setReportsError] = useState(false);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const q = new URLSearchParams({ page: String(page), pageSize: '25' });
    if (type) q.set('type', type);
    if (status) q.set('status', status);
    try {
      const res = await api(`moderation/items?${q}`);
      if (res.status === 403) return setError('forbidden');
      if (!res.ok) return setError('load');
      setData(await res.json());
    } catch {
      /* A network failure is a load error with a retry, not a skeleton
         that spins forever on an unhandled rejection. */
      setError('load');
    }
  }, [page, type, status]);

  const loadReports = useCallback(async () => {
    try {
      /* Reports past the first 25 must stay reachable: the API already
         pages and returns total, the queue just has to ask. */
      const res = await api(`moderation/reports?status=open&page=${reportsPage}&pageSize=25`);
      if (res.ok) {
        const body = (await res.json()) as { items: Report[]; total: number };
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
      setReports(null);
      setReportsError(true);
    }
  }, [reportsPage]);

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

  if (error === 'forbidden') return <Alert tone="error">{t('errors.forbidden' as never)}</Alert>;
  if (error === 'load')
    return (
      <Alert tone="error">
        {t('errors.load' as never)}{' '}
        <Button variant="secondary" onClick={() => void load()}>
          {t('retry' as never)}
        </Button>
      </Alert>
    );
  if (!data) return <Skeleton lines={5} label={t('loading' as never)} />;

  const nextStates = (current: string) =>
    STATUSES.filter((s) => s !== current && current !== 'removed');

  return (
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
                <td>{i.type === 'post' ? t('typePost' as never) : t('typeComment' as never)}</td>
                <td>
                  {i.image_url ? (
                    <img src={photoDisplayUrl(i.image_url)} alt="" width={48} height={48} />
                  ) : null}{' '}
                  {i.title ?? i.body?.slice(0, 80)}
                </td>
                <td>
                  <Badge tone={i.status === 'published' ? 'verified' : 'warning'}>
                    {t(`status.${i.status}` as never)}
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
                  {new Date(i.created_at).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB')}
                </td>
                <td>
                  <Button variant="secondary" onClick={() => setDetail(i)}>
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

      <h2>{t('reportsTitle' as never)}</h2>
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
                  <Badge tone={r.post_status === 'published' ? 'verified' : 'warning'}>
                    {KNOWN_STATUSES.includes(r.post_status)
                      ? t(`status.${r.post_status}` as never)
                      : r.post_status}
                  </Badge>
                </td>
                <td>
                  {new Date(r.created_at).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB')}
                </td>
                <td>
                  <Button variant="secondary" onClick={() => setReportDetail(r)}>
                    {t('details' as never)}
                  </Button>{' '}
                  {(['resolved', 'dismissed'] as const).map((next) => (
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
                  ))}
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
        open={!!reportDetail}
        title={t('details' as never)}
        onClose={() => setReportDetail(null)}
      >
        {reportDetail ? (
          <div>
            <p>
              {t('colReportReason' as never)}: {reportDetail.reason}
            </p>
            <p>
              {t('colReportedPost' as never)}:{' '}
              {reportDetail.post_title ?? <span dir="ltr">{reportDetail.post_id}</span>}
            </p>
            {/* The reported post itself, when it is in the loaded queue page:
                deciding from the detail (design 16) needs the content, not
                only the report row. Absent from the page, nothing is claimed. */}
            {(() => {
              const linked = data?.items.find(
                (item) => item.type === 'post' && item.id === reportDetail.post_id,
              );
              return linked ? (
                <>
                  {linked.image_url ? (
                    <img
                      src={photoDisplayUrl(linked.image_url)}
                      alt=""
                      style={{ maxWidth: '100%' }}
                    />
                  ) : null}
                  {linked.body ? <p style={{ whiteSpace: 'pre-wrap' }}>{linked.body}</p> : null}
                  <p>
                    {t('author' as never)}: <span dir="ltr">{linked.author_id}</span>
                  </p>
                </>
              ) : null;
            })()}
            <p>
              {t('reporter' as never)}: <span dir="ltr">{reportDetail.reporter_id}</span>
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
            {(['resolved', 'dismissed'] as const).map((next) => (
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
            ))}
          </div>
        ) : null}
      </Modal>
      <Modal open={!!detail} title={t('details' as never)} onClose={() => setDetail(null)}>
        {detail ? (
          <div>
            {detail.image_url ? (
              <img src={photoDisplayUrl(detail.image_url)} alt="" style={{ maxWidth: '100%' }} />
            ) : null}
            {detail.title ? <h3>{detail.title}</h3> : null}
            {detail.body ? <p style={{ whiteSpace: 'pre-wrap' }}>{detail.body}</p> : null}
            <p>
              {t('author' as never)}: <span dir="ltr">{detail.author_id}</span>
            </p>
            <p>
              {t('colReports' as never)}: {detail.report_count} ·{' '}
              {new Date(detail.created_at).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-GB')}
            </p>
          </div>
        ) : null}
      </Modal>
      <Modal
        open={!!action}
        title={
          action
            ? action.kind === 'item'
              ? t(`action.${action.next}` as never)
              : t(`reportAction.${action.next}` as never)
            : ''
        }
        onClose={() => setAction(null)}
      >
        {action ? (
          <div>
            {actionError ? <Alert tone="error">{actionError}</Alert> : null}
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
            />
            <Button
              onClick={() => void apply()}
              disabled={busy || (action.kind === 'item' && reason.trim().length < 3)}
            >
              {t('confirm' as never)}
            </Button>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
