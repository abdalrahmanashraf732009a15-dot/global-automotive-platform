'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  penaltyStatus,
  type MyPenalty,
  type PenaltyLevel,
  type PenaltyStatus,
} from '@/lib/penalties';
import { announceSessionLost, onSessionLost } from './session-state';

type State =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'forbidden' }
  | { kind: 'error' }
  | { kind: 'ready'; items: MyPenalty[] };

/**
 * The strings this card renders, resolved on the server by the account page.
 * Passing labels instead of calling useTranslations keeps the next-intl
 * client runtime out of this route's first-load JS: measured at d4e10384,
 * the account page was 120 kB with it and 107 kB without, against a
 * 106 kB baseline + 8 kB allowance (bundle budget gate).
 */
export interface MyPenaltiesLabels {
  title: string;
  lead: string;
  loading: string;
  empty: string;
  retry: string;
  signInPrompt: string;
  signIn: string;
  /** Raw template with a `{level}` placeholder, filled per active penalty. */
  activeBanner: string;
  level: Record<PenaltyLevel, string>;
  levelEffect: Record<PenaltyLevel, string>;
  status: Record<PenaltyStatus, string>;
  reasonLabel: string;
  startsLabel: string;
  expiresLabel: string;
  permanent: string;
  revokedLabel: string;
  revokeReasonLabel: string;
  errors: { forbidden: string; load: string };
}

/**
 * The signed-in user's own penalties (GET /moderation/me/penalties through
 * the same-origin proxy): level, reason, window and status, so a warning or
 * suspension is never silent. Signed-out is a sign-in prompt, a refusal is
 * the forbidden state, and a failure offers a retry — never an empty list
 * pretending there is nothing.
 */
export function MyPenalties({ locale, labels }: { locale: string; labels: MyPenaltiesLabels }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  /* Bumped on session loss: a load already in flight then belongs to
     the old session and must not resurrect the cleared list. */
  const sessionGen = useRef(0);

  const load = useCallback(async () => {
    const gen = sessionGen.current;
    setState({ kind: 'loading' });
    try {
      const res = await fetch('/api/moderation/me/penalties');
      if (gen !== sessionGen.current) return;
      if (res.status === 401) return announceSessionLost();
      if (res.status === 403) return setState({ kind: 'forbidden' });
      if (!res.ok) return setState({ kind: 'error' });
      const items = (await res.json()) as MyPenalty[];
      if (gen !== sessionGen.current) return;
      setState({ kind: 'ready', items: Array.isArray(items) ? items : [] });
    } catch {
      if (gen === sessionGen.current) setState({ kind: 'error' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /* Penalties are personal: sign-out or a lost session anywhere on the
     page drops the loaded list instead of leaving it on screen. */
  useEffect(
    () =>
      onSessionLost(() => {
        sessionGen.current++;
        setState({ kind: 'signed-out' });
      }),
    [],
  );

  const fmt = (iso: string) => new Date(iso).toLocaleString(locale);

  return (
    <section aria-labelledby="my-penalties-title">
      <h2 id="my-penalties-title">{labels.title}</h2>
      <p>{labels.lead}</p>
      {state.kind === 'loading' ? (
        <p role="status" aria-busy="true">
          {labels.loading}
        </p>
      ) : state.kind === 'signed-out' ? (
        <p>
          {labels.signInPrompt}{' '}
          <Link className="btn ghost" href={`/${locale}/sign-in?next=/${locale}/account`}>
            {labels.signIn}
          </Link>
        </p>
      ) : state.kind === 'forbidden' ? (
        <p role="alert">{labels.errors.forbidden}</p>
      ) : state.kind === 'error' ? (
        <p role="alert">
          {labels.errors.load}{' '}
          <button type="button" onClick={() => void load()}>
            {labels.retry}
          </button>
        </p>
      ) : state.items.length === 0 ? (
        <p>{labels.empty}</p>
      ) : (
        <>
          {state.items
            .filter((p) => p.active)
            .map((p) => (
              <p key={`active-${p.id}`} role="alert">
                {labels.activeBanner.replace('{level}', labels.level[p.level])}{' '}
                {labels.levelEffect[p.level]}
              </p>
            ))}
          <ul>
            {state.items.map((p) => {
              const st = penaltyStatus(p);
              return (
                <li key={p.id}>
                  <strong>{labels.level[p.level]}</strong> · {labels.status[st]}
                  <br />
                  {labels.reasonLabel}: {p.reason}
                  <br />
                  {labels.startsLabel}: {fmt(p.starts_at)} · {labels.expiresLabel}:{' '}
                  {p.expires_at ? fmt(p.expires_at) : labels.permanent}
                  {p.revoked_at ? (
                    <>
                      <br />
                      {labels.revokedLabel}: {fmt(p.revoked_at)}
                      {p.revoke_reason ? ` · ${labels.revokeReasonLabel}: ${p.revoke_reason}` : ''}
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
