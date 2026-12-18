'use client';
import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Badge, Button, Modal, Skeleton, TextField } from '@gap/ui';

interface Item {
  type: 'post' | 'comment';
  id: string;
  author_id: string;
  title: string | null;
  body: string | null;
  status: string;
  created_at: string;
}

const STATUSES = ['published', 'hidden', 'removed'] as const;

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
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; items: Item[] } | null>(null);
  const [error, setError] = useState<'load' | 'forbidden' | null>(null);
  const [action, setAction] = useState<{ item: Item; next: string } | null>(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const q = new URLSearchParams({ page: String(page), pageSize: '25' });
    if (type) q.set('type', type);
    if (status) q.set('status', status);
    const res = await api(`moderation/items?${q}`);
    if (res.status === 403) return setError('forbidden');
    if (!res.ok) return setError('load');
    setData(await res.json());
  }, [page, type, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const apply = async () => {
    if (!action || reason.trim().length < 3) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await api(`moderation/items/${action.item.type}/${action.item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: action.next, reason: reason.trim() }),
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
    } finally {
      setBusy(false);
    }
  };

  if (error === 'forbidden') return <Alert tone="error">{t('errors.forbidden' as never)}</Alert>;
  if (error === 'load') return <Alert tone="error">{t('errors.load' as never)}</Alert>;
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
            {STATUSES.map((s) => (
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
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t('colType' as never)}</th>
                <th>{t('colContent' as never)}</th>
                <th>{t('colStatus' as never)}</th>
                <th>{t('colCreated' as never)}</th>
                <th>{t('colActions' as never)}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((i) => (
                <tr key={`${i.type}-${i.id}`}>
                  <td>{i.type === 'post' ? t('typePost' as never) : t('typeComment' as never)}</td>
                  <td>{i.title ?? i.body?.slice(0, 80)}</td>
                  <td>
                    <Badge tone={i.status === 'published' ? 'verified' : 'warning'}>
                      {t(`status.${i.status}` as never)}
                    </Badge>
                  </td>
                  <td>{new Date(i.created_at).toLocaleDateString()}</td>
                  <td>
                    {nextStates(i.status).map((next) => (
                      <Button
                        key={next}
                        variant="secondary"
                        onClick={() => {
                          setAction({ item: i, next });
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
        </div>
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

      <Modal
        open={!!action}
        title={action ? t(`action.${action.next}` as never) : ''}
        onClose={() => setAction(null)}
      >
        {action ? (
          <div>
            {actionError ? <Alert tone="error">{actionError}</Alert> : null}
            <p>{t('reasonRequired' as never)}</p>
            <TextField
              label={t('reason' as never)}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
            <Button onClick={() => void apply()} disabled={busy || reason.trim().length < 3}>
              {t('confirm' as never)}
            </Button>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
