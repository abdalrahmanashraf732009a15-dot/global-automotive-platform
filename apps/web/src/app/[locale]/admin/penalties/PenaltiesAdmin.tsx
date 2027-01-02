'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Alert, Badge, Button, Modal, Skeleton, TextField } from '@gap/ui';
import {
  PENALTY_LEVELS,
  PENALTY_STATUSES,
  buildCreatePenaltyPayload,
  isUuid,
  isValidRevokeReason,
  penaltyEffectiveDays,
  penaltyErrorKey,
  penaltyStatus,
  type AdminPenalty,
  type CreatePenaltyPayload,
  type PenaltyLevel,
  type PenaltyStatusFilter,
} from '@/lib/penalties';
import { onSessionLost } from '@/components/session-state';

const PAGE_SIZE = 25;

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
 * Penalties console (admin/moderator): issue warn/suspend/ban, list by
 * status or account, and revoke a live penalty with a reason. Every call
 * goes through the same-origin admin proxy; the API re-checks the role, the
 * DTO rules and self-penalty, and its answer is what this page shows —
 * loading, empty, error and forbidden are all explicit states.
 */
export function PenaltiesAdmin({ initialUserId = '' }: { initialUserId?: string }) {
  const t = useTranslations('admin.penalties' as never);
  const tc = useTranslations('admin.common' as never);
  const locale = useLocale();
  const [status, setStatus] = useState<PenaltyStatusFilter>('active');
  const [filterUserId, setFilterUserId] = useState(initialUserId);
  const [appliedUserId, setAppliedUserId] = useState(isUuid(initialUserId) ? initialUserId : '');
  const [filterError, setFilterError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; items: AdminPenalty[] } | null>(null);
  const [error, setError] = useState<'load' | 'forbidden' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Issue form
  const [userId, setUserId] = useState(initialUserId);
  const [level, setLevel] = useState<PenaltyLevel>('warn');
  const [reason, setReason] = useState('');
  const [durationDays, setDurationDays] = useState('');
  const [issueError, setIssueError] = useState<string | null>(null);
  const [issuing, setIssuing] = useState(false);
  /* Issuing — above all a permanent ban — never fires from the form's
     first click: a valid form only arms this snapshot, and the
     confirmation modal executes exactly it. An invalid form arms
     nothing (fail closed), and cancelling sends nothing. */
  const [pendingIssue, setPendingIssue] = useState<CreatePenaltyPayload | null>(null);

  // Revoke modal
  const [revoking, setRevoking] = useState<AdminPenalty | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /* Bumped on session loss so an in-flight load cannot resurrect the
     cleared penalty rows. */
  const sessionGen = useRef(0);

  /* Penalty rows and the half-written issue/revoke forms are personal:
     sign-out or a lost session (here or in another tab) clears them and
     lands on the forbidden state. The applied filter stays untouched —
     changing it would retrigger the load effect and flash the form. */
  useEffect(
    () =>
      onSessionLost(() => {
        sessionGen.current++;
        setData(null);
        setNotice(null);
        setFilterUserId('');
        setFilterError(null);
        setUserId('');
        setReason('');
        setDurationDays('');
        setIssueError(null);
        setIssuing(false);
        setPendingIssue(null);
        setRevoking(null);
        setRevokeReason('');
        setRevokeError(null);
        setBusy(false);
        setError('forbidden');
      }),
    [],
  );

  const load = useCallback(
    async (
      over: { status?: PenaltyStatusFilter; page?: number; userId?: string } = {},
    ): Promise<{ total: number; items: AdminPenalty[] } | null> => {
      const gen = sessionGen.current;
      setError(null);
      try {
        const q = new URLSearchParams({
          status: over.status ?? status,
          page: String(over.page ?? page),
          pageSize: String(PAGE_SIZE),
        });
        const uid = over.userId ?? appliedUserId;
        if (uid) q.set('userId', uid);
        const res = await api(`moderation/penalties?${q}`);
        if (gen !== sessionGen.current) return null;
        if (res.status === 401 || res.status === 403) {
          setError('forbidden');
          return null;
        }
        if (!res.ok) {
          setError('load');
          return null;
        }
        const body = (await res.json()) as { total: number; items: AdminPenalty[] };
        if (gen !== sessionGen.current) return null;
        setData(body);
        return body;
      } catch {
        if (gen === sessionGen.current) setError('load');
        return null;
      }
    },
    [page, status, appliedUserId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const applyFilter = () => {
    const value = filterUserId.trim();
    if (value !== '' && !isUuid(value)) {
      setFilterError(t('errors.invalidUserId' as never));
      return;
    }
    setFilterError(null);
    setPage(1);
    setAppliedUserId(value);
  };

  /* First click: validate and arm the confirmation snapshot only. */
  const armIssue = () => {
    if (issuing) return;
    const built = buildCreatePenaltyPayload({ userId, level, reason, durationDays });
    if (!built.ok) {
      const key =
        built.error === 'userId'
          ? 'errors.invalidUserId'
          : built.error === 'level'
            ? 'errors.invalidLevel'
            : built.error === 'reason'
              ? 'errors.invalidReason'
              : 'errors.invalidDuration';
      setIssueError(t(key as never));
      setPendingIssue(null);
      return;
    }
    setIssueError(null);
    setPendingIssue(built.payload);
  };

  /* Second, deliberate click in the confirmation modal: execute the
     snapshot exactly as read there, never the (possibly edited) form. */
  const issue = async () => {
    if (!pendingIssue || issuing) return;
    const built = { ok: true as const, payload: pendingIssue };
    setIssuing(true);
    setIssueError(null);
    setNotice(null);
    try {
      const res = await api('moderation/penalties', {
        method: 'POST',
        body: JSON.stringify(built.payload),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { code?: string };
        setIssueError(t(`errors.${penaltyErrorKey(res.status, body.code)}` as never));
        return;
      }
      const created = (await res.json().catch(() => ({}))) as AdminPenalty;
      setPendingIssue(null);
      setNotice(
        created.suggestedLevel && created.suggestedLevel !== built.payload.level
          ? t(
              'issuedSuggested' as never,
              {
                level: t(`level.${created.suggestedLevel}` as never),
              } as never,
            )
          : t('issued' as never),
      );
      setReason('');
      setDurationDays('');
      setStatus('active');
      setPage(1);
      setAppliedUserId(built.payload.userId);
      setFilterUserId(built.payload.userId);
      await load({ status: 'active', page: 1, userId: built.payload.userId });
    } catch {
      setIssueError(t('errors.save' as never));
    } finally {
      setIssuing(false);
    }
  };

  const revoke = async () => {
    if (!revoking || busy) return;
    if (!isValidRevokeReason(revokeReason)) {
      setRevokeError(t('errors.invalidRevokeReason' as never));
      return;
    }
    setBusy(true);
    setRevokeError(null);
    setNotice(null);
    try {
      const res = await api(`moderation/penalties/${revoking.id}/revoke`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: revokeReason.trim() }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { code?: string };
        setRevokeError(t(`errors.${penaltyErrorKey(res.status, body.code)}` as never));
        return;
      }
      setRevoking(null);
      setRevokeReason('');
      setNotice(t('revoked' as never));
      /* Revoking the last row of a later page leaves that page empty; step
         back one page instead of stranding the reviewer on a blank list. */
      const fresh = await load();
      if (fresh && fresh.items.length === 0 && page > 1) {
        setPage(page - 1);
        await load({ page: page - 1 });
      }
    } catch {
      setRevokeError(t('errors.save' as never));
    } finally {
      setBusy(false);
    }
  };

  if (error === 'forbidden') return <Alert tone="error">{t('errors.forbidden' as never)}</Alert>;

  const fmt = (iso: string) => new Date(iso).toLocaleString(locale);

  return (
    <>
      <p className="admin-lede">{t('lead' as never)}</p>
      {notice ? <Alert>{notice}</Alert> : null}

      <h2>{t('issueTitle' as never)}</h2>
      <p className="admin-hint">{t('issueLead' as never)}</p>
      {issueError ? <Alert tone="error">{issueError}</Alert> : null}
      <div className="admin-form">
        <TextField
          label={t('userId' as never)}
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          dir="ltr"
          required
        />
        <p className="admin-hint">{t('userIdHint' as never)}</p>
        <label className="admin-block">
          {t('levelLabel' as never)}
          <select value={level} onChange={(e) => setLevel(e.target.value as PenaltyLevel)}>
            {PENALTY_LEVELS.map((l) => (
              <option key={l} value={l}>
                {t(`level.${l}` as never)}
              </option>
            ))}
          </select>
        </label>
        <p className="admin-hint">{t(`levelEffect.${level}` as never)}</p>
        <label className="admin-block">
          {t('reason' as never)}
          <textarea
            className="admin-textarea"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={500}
            required
          />
        </label>
        <p className="admin-hint">{t('reasonRequired' as never)}</p>
        <TextField
          label={t('durationDays' as never)}
          value={durationDays}
          onChange={(e) => setDurationDays(e.target.value)}
          inputMode="numeric"
          dir="ltr"
        />
        <p className="admin-hint">{t('durationHint' as never)}</p>
        <div className="admin-actions">
          <Button onClick={armIssue} disabled={issuing}>
            {issuing ? t('issuing' as never) : t('issue' as never)}
          </Button>
        </div>
      </div>

      <div className="admin-toolbar">
        <label>
          {t('filterStatus' as never)}{' '}
          <select
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value as PenaltyStatusFilter);
            }}
          >
            {PENALTY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`status.${s}` as never)}
              </option>
            ))}
          </select>
        </label>
        <TextField
          label={t('filterUserId' as never)}
          value={filterUserId}
          onChange={(e) => setFilterUserId(e.target.value)}
          dir="ltr"
          error={filterError ?? undefined}
        />
        <Button variant="secondary" onClick={applyFilter}>
          {t('search' as never)}
        </Button>
      </div>
      <p className="admin-hint">{t('filterUserIdHint' as never)}</p>

      {error === 'load' ? (
        <>
          <Alert tone="error">{t('errors.load' as never)}</Alert>
          <Button variant="secondary" onClick={() => void load()}>
            {t('retry' as never)}
          </Button>
        </>
      ) : !data ? (
        <Skeleton lines={5} label={t('loading' as never)} />
      ) : data.items.length === 0 ? (
        <>
          <p>{t('empty' as never)}</p>
          {page > 1 ? (
            <div className="admin-pager">
              <Button variant="secondary" onClick={() => setPage(page - 1)}>
                {t('prev' as never)}
              </Button>
              <span>
                {page} / {Math.max(1, Math.ceil(data.total / PAGE_SIZE))}
              </span>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <table className="admin-table" tabIndex={0}>
            <thead>
              <tr>
                <th>{t('colUser' as never)}</th>
                <th>{t('colLevel' as never)}</th>
                <th>{t('colReason' as never)}</th>
                <th>{t('colStatus' as never)}</th>
                <th>{t('colWindow' as never)}</th>
                <th>{t('colIssuedBy' as never)}</th>
                <th>{t('colActions' as never)}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => {
                const st = penaltyStatus(p);
                return (
                  <tr key={p.id}>
                    <td className="admin-cell-id" dir="ltr">
                      {p.user_id}
                    </td>
                    <td>
                      <Badge tone={p.level === 'warn' ? 'warning' : 'neutral'}>
                        {t(`level.${p.level}` as never)}
                      </Badge>
                    </td>
                    <td className="admin-cell-wrap">
                      {p.reason}
                      {p.revoke_reason ? (
                        <span className="admin-hint">
                          {' '}
                          ({t('revokeReasonLabel' as never)}: {p.revoke_reason})
                        </span>
                      ) : null}
                    </td>
                    <td>{t(`status.${st}` as never)}</td>
                    <td>
                      {fmt(p.starts_at)} –{' '}
                      {p.expires_at ? fmt(p.expires_at) : t('permanent' as never)}
                    </td>
                    <td className="admin-cell-id" dir="ltr">
                      {p.issued_by}
                    </td>
                    <td>
                      {st === 'active' || st === 'scheduled' ? (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setRevoking(p);
                            setRevokeReason('');
                            setRevokeError(null);
                          }}
                        >
                          {t('revoke' as never)}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="admin-pager">
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              {t('prev' as never)}
            </Button>
            <span>
              {page} / {Math.max(1, Math.ceil(data.total / PAGE_SIZE))}
            </span>
            <Button
              variant="secondary"
              disabled={page * PAGE_SIZE >= data.total}
              onClick={() => setPage(page + 1)}
            >
              {t('next' as never)}
            </Button>
          </div>
        </>
      )}

      <Modal
        closeLabel={tc('close' as never)}
        open={!!pendingIssue}
        title={
          pendingIssue
            ? t(
                'issueConfirmTitle' as never,
                { level: t(`level.${pendingIssue.level}` as never) } as never,
              )
            : t('issueTitle' as never)
        }
        onClose={() => {
          if (!issuing) setPendingIssue(null);
        }}
      >
        {pendingIssue ? (
          <div>
            {issueError ? <Alert tone="error">{issueError}</Alert> : null}
            <p>
              <Badge tone={pendingIssue.level === 'warn' ? 'warning' : 'neutral'}>
                {t(`level.${pendingIssue.level}` as never)}
              </Badge>{' '}
              <span dir="ltr">{pendingIssue.userId}</span>
            </p>
            <p>{pendingIssue.reason}</p>
            <p>
              {t('durationDays' as never)}:{' '}
              {penaltyEffectiveDays(pendingIssue) === null
                ? t('permanent' as never)
                : penaltyEffectiveDays(pendingIssue)}
            </p>
            <p className="admin-hint">{t(`levelEffect.${pendingIssue.level}` as never)}</p>
            <p>
              {t(
                'issueConfirmBody' as never,
                {
                  level: t(`level.${pendingIssue.level}` as never),
                  userId: pendingIssue.userId,
                  duration:
                    penaltyEffectiveDays(pendingIssue) === null
                      ? t('permanent' as never)
                      : String(penaltyEffectiveDays(pendingIssue)),
                } as never,
              )}
            </p>
            <div className="admin-actions">
              <Button onClick={() => void issue()} disabled={issuing}>
                {issuing
                  ? t('issuing' as never)
                  : t(
                      'issueConfirmButton' as never,
                      { level: t(`level.${pendingIssue.level}` as never) } as never,
                    )}
              </Button>
              <Button
                variant="secondary"
                disabled={issuing}
                onClick={() => {
                  if (!issuing) setPendingIssue(null);
                }}
              >
                {t('cancel' as never)}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        closeLabel={tc('close' as never)}
        open={!!revoking}
        title={
          revoking
            ? t(
                'revokeConfirmTitle' as never,
                { level: t(`level.${revoking.level}` as never) } as never,
              )
            : t('revokeTitle' as never)
        }
        onClose={() => {
          if (!busy) setRevoking(null);
        }}
      >
        {revoking ? (
          <div>
            {revokeError ? <Alert tone="error">{revokeError}</Alert> : null}
            <p>
              {t(`level.${revoking.level}` as never)} — {revoking.reason}
            </p>
            <p>
              {t(
                'revokeConfirmBody' as never,
                {
                  level: t(`level.${revoking.level}` as never),
                  userId: revoking.user_id,
                  expires: revoking.expires_at ? fmt(revoking.expires_at) : t('permanent' as never),
                } as never,
              )}
            </p>
            <p>{t('reasonRequired' as never)}</p>
            <TextField
              label={t('revokeReasonLabel' as never)}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              maxLength={500}
              required
            />
            <div className="admin-actions">
              <Button
                onClick={() => void revoke()}
                disabled={busy || !isValidRevokeReason(revokeReason)}
              >
                {t(
                  'revokeConfirmButton' as never,
                  { level: t(`level.${revoking.level}` as never) } as never,
                )}
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  if (!busy) setRevoking(null);
                }}
              >
                {t('cancel' as never)}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
