'use client';
import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Badge, Button, Modal, Skeleton, TextField } from '@gap/ui';

interface UserRow {
  id: string;
  email: string;
  status: string;
  roles: string[];
  last_login_at: string | null;
  created_at: string;
}
interface UserDetail extends UserRow {
  active_sessions: number;
}

const ALL_ROLES = ['user', 'moderator', 'admin'];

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

export function UsersAdmin() {
  const t = useTranslations('admin.users' as never);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; items: UserRow[] } | null>(null);
  const [error, setError] = useState<'load' | 'forbidden' | null>(null);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const q = new URLSearchParams({ page: String(page), pageSize: '25' });
    if (search) q.set('search', search);
    if (role) q.set('role', role);
    const res = await api(`users?${q}`);
    if (res.status === 403) return setError('forbidden');
    if (!res.ok) return setError('load');
    setData(await res.json());
  }, [page, search, role]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (id: string) => {
    setDetailError(null);
    const res = await api(`users/${id}`);
    if (!res.ok) return setDetailError(t('errors.load' as never));
    setDetail(await res.json());
  };

  const toggleRole = (code: string) => {
    if (!detail) return;
    const has = detail.roles.includes(code);
    setDetail({
      ...detail,
      roles: has ? detail.roles.filter((r) => r !== code) : [...detail.roles, code],
    });
  };

  const saveRoles = async () => {
    if (!detail || detail.roles.length === 0) return;
    setBusy(true);
    setDetailError(null);
    try {
      const res = await api(`users/${detail.id}/roles`, {
        method: 'PATCH',
        body: JSON.stringify({ roles: detail.roles }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { code?: string };
        setDetailError(
          body.code === 'LAST_ADMIN'
            ? t('errors.lastAdmin' as never)
            : body.code === 'CANNOT_CHANGE_OWN_ROLE'
              ? t('errors.ownRole' as never)
              : t('errors.save' as never),
        );
        return;
      }
      await load();
      setDetail(null);
    } finally {
      setBusy(false);
    }
  };

  const revokeSessions = async () => {
    if (!detail) return;
    setBusy(true);
    setDetailError(null);
    try {
      const res = await api(`users/${detail.id}/sessions/revoke`, { method: 'POST' });
      if (!res.ok) return setDetailError(t('errors.save' as never));
      await openDetail(detail.id);
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (error === 'forbidden') return <Alert tone="error">{t('errors.forbidden' as never)}</Alert>;
  if (error === 'load') return <Alert tone="error">{t('errors.load' as never)}</Alert>;
  if (!data) return <Skeleton lines={5} label={t('loading' as never)} />;

  return (
    <>
      <div className="admin-toolbar">
        <TextField
          label={t('search' as never)}
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          type="search"
        />
        <label>
          {t('filterRole' as never)}{' '}
          <select
            value={role}
            onChange={(e) => {
              setPage(1);
              setRole(e.target.value);
            }}
          >
            <option value="">{t('allRoles' as never)}</option>
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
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
                <th>{t('colEmail' as never)}</th>
                <th>{t('colStatus' as never)}</th>
                <th>{t('colRoles' as never)}</th>
                <th>{t('colCreated' as never)}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((u) => (
                <tr key={u.id}>
                  <td>
                    <button
                      type="button"
                      className="gap-link"
                      onClick={() => void openDetail(u.id)}
                    >
                      {u.email}
                    </button>
                  </td>
                  <td>{u.status}</td>
                  <td>
                    {u.roles.map((r) => (
                      <Badge key={r} tone={r === 'admin' ? 'warning' : 'neutral'}>
                        {r}
                      </Badge>
                    ))}
                  </td>
                  <td>{new Date(u.created_at).toLocaleDateString()}</td>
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

      <Modal open={!!detail} title={detail?.email ?? ''} onClose={() => setDetail(null)}>
        {detail ? (
          <div>
            {detailError ? <Alert tone="error">{detailError}</Alert> : null}
            <p>
              {t('colStatus' as never)}: {detail.status} · {t('activeSessions' as never)}:{' '}
              {detail.active_sessions}
            </p>
            <fieldset>
              <legend>{t('colRoles' as never)}</legend>
              {ALL_ROLES.map((r) => (
                <label key={r} style={{ display: 'block' }}>
                  <input
                    type="checkbox"
                    checked={detail.roles.includes(r)}
                    onChange={() => toggleRole(r)}
                  />{' '}
                  {r}
                </label>
              ))}
            </fieldset>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <Button onClick={() => void saveRoles()} disabled={busy || detail.roles.length === 0}>
                {t('saveRoles' as never)}
              </Button>
              <Button variant="secondary" onClick={() => void revokeSessions()} disabled={busy}>
                {t('revokeSessions' as never)}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
