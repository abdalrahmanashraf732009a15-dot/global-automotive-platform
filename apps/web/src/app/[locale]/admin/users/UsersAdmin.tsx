'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Badge, Button, Modal, Skeleton, TextField } from '@gap/ui';
import { onSessionLost } from '@/components/session-state';
import { sameRoleSet } from '@/lib/admin-users';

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
  const tc = useTranslations('admin.common' as never);
  const ts = useTranslations('states' as never);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; items: UserRow[] } | null>(null);
  const [error, setError] = useState<'load' | 'forbidden' | null>(null);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  /* A detail that never opened has no modal to report in: its error stands
     above the table instead of being set where nobody can see it. */
  const [openError, setOpenError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* The roles the server last reported for the open detail: saving is only
     offered when the ticked set differs from this, so an unchanged save
     can never masquerade as a deliberate grant. */
  const [savedRoles, setSavedRoles] = useState<string[]>([]);
  /* Sensitive writes (granting roles, revoking every session) never fire
     from the first click: the click only arms this snapshot, and the
     confirm step inside the same modal executes exactly the snapshot —
     what the admin read is what is sent, even if the detail behind it
     were to change. Cancelling sends nothing. */
  const [pending, setPending] = useState<
    | { kind: 'roles'; id: string; email: string; roles: string[] }
    | { kind: 'revoke'; id: string; email: string; sessions: number }
    | null
  >(null);
  /* Search-as-you-type fires a load per keystroke; only the newest answer
     may land, or a slow earlier one overwrites the current filter's rows. */
  const loadSeq = useRef(0);
  const detailSeq = useRef(0);

  /* User rows are personal: sign-out or a lost session (here or in
     another tab) clears the table and any open detail and lands on the
     forbidden state. Bumping both sequence guards keeps an in-flight
     load/detail from resurrecting them; search/role/page stay untouched
     so the load effect does not refire and flash the table. */
  useEffect(
    () =>
      onSessionLost(() => {
        loadSeq.current++;
        detailSeq.current++;
        setData(null);
        setDetail(null);
        setSavedRoles([]);
        setPending(null);
        setDetailError(null);
        setOpenError(null);
        setBusy(false);
        setError('forbidden');
      }),
    [],
  );

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setError(null);
    const q = new URLSearchParams({ page: String(page), pageSize: '25' });
    if (search) q.set('search', search);
    if (role) q.set('role', role);
    try {
      const res = await api(`users?${q}`);
      if (seq !== loadSeq.current) return;
      if (res.status === 401 || res.status === 403) return setError('forbidden');
      if (!res.ok) return setError('load');
      const body = (await res.json()) as { total: number; items: UserRow[] };
      if (seq !== loadSeq.current) return;
      setData(body);
    } catch {
      if (seq === loadSeq.current) setError('load');
    }
  }, [page, search, role]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (id: string, insideModal = false) => {
    const seq = ++detailSeq.current;
    setDetailError(null);
    setOpenError(null);
    try {
      const res = await api(`users/${id}`);
      if (seq !== detailSeq.current) return;
      if (res.status === 401 || res.status === 403) return setError('forbidden');
      if (!res.ok)
        return insideModal
          ? setDetailError(t('errors.load' as never))
          : setOpenError(t('errors.load' as never));
      const body = (await res.json()) as UserDetail;
      if (seq !== detailSeq.current) return;
      setDetail(body);
      setSavedRoles(body.roles);
      setPending(null);
    } catch {
      if (seq !== detailSeq.current) return;
      if (insideModal) setDetailError(t('errors.load' as never));
      else setOpenError(t('errors.load' as never));
    }
  };

  const toggleRole = (code: string) => {
    if (!detail || busy) return;
    const has = detail.roles.includes(code);
    setDetail({
      ...detail,
      roles: has ? detail.roles.filter((r) => r !== code) : [...detail.roles, code],
    });
  };

  const saveRoles = async () => {
    /* Fail closed: only the armed confirmation snapshot may execute, and
       only a non-empty set that differs from the server's. */
    if (!pending || pending.kind !== 'roles' || busy) return;
    if (pending.roles.length === 0 || sameRoleSet(pending.roles, savedRoles)) return;
    setBusy(true);
    setDetailError(null);
    try {
      const res = await api(`users/${pending.id}/roles`, {
        method: 'PATCH',
        body: JSON.stringify({ roles: pending.roles }),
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
      setPending(null);
      setDetail(null);
    } catch {
      setDetailError(t('errors.save' as never));
    } finally {
      setBusy(false);
    }
  };

  const revokeSessions = async () => {
    if (!pending || pending.kind !== 'revoke' || busy) return;
    setBusy(true);
    setDetailError(null);
    try {
      const res = await api(`users/${pending.id}/sessions/revoke`, { method: 'POST' });
      if (!res.ok) return setDetailError(t('errors.save' as never));
      setPending(null);
      await openDetail(pending.id, true);
      await load();
    } catch {
      setDetailError(t('errors.save' as never));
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
          {ts('retry' as never)}
        </Button>
      </Alert>
    );
  if (!data) return <Skeleton lines={5} label={t('loading' as never)} />;

  return (
    <>
      {openError ? <Alert tone="error">{openError}</Alert> : null}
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
                  <button type="button" className="gap-link" onClick={() => void openDetail(u.id)}>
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
        closeLabel={tc('close' as never)}
        open={!!detail}
        title={detail?.email ?? ''}
        onClose={() => {
          if (!busy) {
            setPending(null);
            setDetail(null);
          }
        }}
      >
        {detail ? (
          <div>
            {detailError ? <Alert tone="error">{detailError}</Alert> : null}
            {pending ? (
              /* Confirmation step: the exact account and outcome, read
                 before anything is sent. Cancel returns to the detail
                 with nothing executed. */
              <div
                role="alertdialog"
                aria-label={
                  pending.kind === 'roles'
                    ? t('confirmRolesTitle' as never, { email: pending.email } as never)
                    : t('confirmRevokeTitle' as never, { email: pending.email } as never)
                }
              >
                <p>
                  <strong>
                    {pending.kind === 'roles'
                      ? t('confirmRolesTitle' as never, { email: pending.email } as never)
                      : t('confirmRevokeTitle' as never, { email: pending.email } as never)}
                  </strong>
                </p>
                <p>
                  {pending.kind === 'roles'
                    ? t(
                        'confirmRolesBody' as never,
                        {
                          email: pending.email,
                          from: savedRoles.join(', '),
                          to: pending.roles.join(', '),
                        } as never,
                      )
                    : t(
                        'confirmRevokeBody' as never,
                        { email: pending.email, sessions: pending.sessions } as never,
                      )}
                </p>
                {pending.kind === 'roles' ? (
                  <p>
                    {t('colRoles' as never)}:{' '}
                    {pending.roles.map((r) => (
                      <Badge key={r} tone={r === 'admin' ? 'warning' : 'neutral'}>
                        {r}
                      </Badge>
                    ))}
                  </p>
                ) : (
                  <p>
                    {t('activeSessions' as never)}: {pending.sessions}
                  </p>
                )}
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <Button
                    onClick={() => void (pending.kind === 'roles' ? saveRoles() : revokeSessions())}
                    disabled={busy}
                  >
                    {pending.kind === 'roles'
                      ? t('confirmRolesButton' as never, { email: pending.email } as never)
                      : t('confirmRevokeButton' as never, { email: pending.email } as never)}
                  </Button>
                  <Button variant="secondary" onClick={() => setPending(null)} disabled={busy}>
                    {tc('cancel' as never)}
                  </Button>
                </div>
              </div>
            ) : (
              <>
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
                        disabled={busy}
                        onChange={() => toggleRole(r)}
                      />{' '}
                      {r}
                    </label>
                  ))}
                </fieldset>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <Button
                    onClick={() =>
                      setPending({
                        kind: 'roles',
                        id: detail.id,
                        email: detail.email,
                        roles: [...detail.roles],
                      })
                    }
                    disabled={
                      busy || detail.roles.length === 0 || sameRoleSet(detail.roles, savedRoles)
                    }
                  >
                    {t('saveRoles' as never)}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      setPending({
                        kind: 'revoke',
                        id: detail.id,
                        email: detail.email,
                        sessions: detail.active_sessions,
                      })
                    }
                    disabled={busy}
                  >
                    {t('revokeSessions' as never)}
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
