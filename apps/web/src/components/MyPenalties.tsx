'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { penaltyStatus, type MyPenalty } from '@/lib/penalties';

type State =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'forbidden' }
  | { kind: 'error' }
  | { kind: 'ready'; items: MyPenalty[] };

/**
 * The signed-in user's own penalties (GET /moderation/me/penalties through
 * the same-origin proxy): level, reason, window and status, so a warning or
 * suspension is never silent. Signed-out is a sign-in prompt, a refusal is
 * the forbidden state, and a failure offers a retry — never an empty list
 * pretending there is nothing.
 */
export function MyPenalties() {
  const t = useTranslations('penalties');
  const locale = useLocale();
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const res = await fetch('/api/moderation/me/penalties');
      if (res.status === 401) return setState({ kind: 'signed-out' });
      if (res.status === 403) return setState({ kind: 'forbidden' });
      if (!res.ok) return setState({ kind: 'error' });
      const items = (await res.json()) as MyPenalty[];
      setState({ kind: 'ready', items: Array.isArray(items) ? items : [] });
    } catch {
      setState({ kind: 'error' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const fmt = (iso: string) => new Date(iso).toLocaleString(locale);

  return (
    <section aria-labelledby="my-penalties-title">
      <h2 id="my-penalties-title">{t('title')}</h2>
      <p>{t('lead')}</p>
      {state.kind === 'loading' ? (
        <p role="status" aria-busy="true">
          {t('loading')}
        </p>
      ) : state.kind === 'signed-out' ? (
        <p>
          {t('signInPrompt')}{' '}
          <Link className="btn ghost" href={`/${locale}/sign-in`}>
            {t('signIn')}
          </Link>
        </p>
      ) : state.kind === 'forbidden' ? (
        <p role="alert">{t('errors.forbidden')}</p>
      ) : state.kind === 'error' ? (
        <p role="alert">
          {t('errors.load')}{' '}
          <button type="button" onClick={() => void load()}>
            {t('retry')}
          </button>
        </p>
      ) : state.items.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <>
          {state.items
            .filter((p) => p.active)
            .map((p) => (
              <p key={`active-${p.id}`} role="alert">
                {t('activeBanner', { level: t(`level.${p.level}`) })} {t(`levelEffect.${p.level}`)}
              </p>
            ))}
          <ul>
            {state.items.map((p) => {
              const st = penaltyStatus(p);
              return (
                <li key={p.id}>
                  <strong>{t(`level.${p.level}`)}</strong> · {t(`status.${st}`)}
                  <br />
                  {t('reasonLabel')}: {p.reason}
                  <br />
                  {t('startsLabel')}: {fmt(p.starts_at)} · {t('expiresLabel')}:{' '}
                  {p.expires_at ? fmt(p.expires_at) : t('permanent')}
                  {p.revoked_at ? (
                    <>
                      <br />
                      {t('revokedLabel')}: {fmt(p.revoked_at)}
                      {p.revoke_reason ? ` · ${t('revokeReasonLabel')}: ${p.revoke_reason}` : ''}
                    </>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
