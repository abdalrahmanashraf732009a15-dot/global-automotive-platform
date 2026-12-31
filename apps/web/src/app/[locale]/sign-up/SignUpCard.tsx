'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { safeNext } from '@/lib/auth-next';

/** The card half of the sign-up screen: a real form against
 *  /api/auth/register. Sign-up only — signing in to an existing account is
 *  the separate /sign-in page, linked below. Every field here is stored by
 *  the API (name, email, password); there is no decorative field. If the
 *  deployment has registration closed, the API says so and the form shows
 *  that plainly instead of pretending. */
export function SignUpCard({
  locale,
  registrationOpen = false,
}: {
  locale: string;
  registrationOpen?: boolean;
}) {
  const t = useTranslations('pages.signUp');
  const v = useTranslations('vision');
  const f = useTranslations('footer');
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(!registrationOpen);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError(t('passwordMismatch'));
      return;
    }
    if (!agree) {
      setError(t('agreeRequired'));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          displayName: fullName.trim() || undefined,
          locale,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { code?: string };
        if (data.code === 'REGISTRATION_CLOSED') setClosed(true);
        else if (data.code === 'EMAIL_TAKEN') setError(t('emailTaken'));
        else setError(t('failed'));
        return;
      }
      router.push(safeNext(new URLSearchParams(window.location.search).get('next'), locale));
      router.refresh();
    } catch {
      setError(t('failed'));
    } finally {
      setBusy(false);
    }
  }

  if (closed) {
    return (
      <>
        <div className="auth-closed">
          <h3>{t('closedTitle')}</h3>
          <p>{t('closedBody')}</p>
        </div>
        <p className="auth-note">
          {v('authHaveAccount')} <Link href={`/${locale}/sign-in`}>{v('authLogin')}</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <form className="auth-form" onSubmit={submit}>
        {error ? (
          <p className="auth-error" role="alert">
            {error}
          </p>
        ) : null}
        <label className="auth-lab">
          <span>{t('fullName')}</span>
          <input
            type="text"
            autoComplete="name"
            maxLength={80}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </label>
        <label className="auth-lab">
          <span>{t('email')}</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="auth-lab">
          <span>
            {t('password')} — {t('passwordHint')}
          </span>
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label className="auth-lab">
          <span>{t('confirmPassword')}</span>
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            maxLength={128}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>
        <label className="auth-remember">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>
            {t('agree')} (<Link href={`/${locale}/terms`}>{f('terms')}</Link> ·{' '}
            <Link href={`/${locale}/privacy`}>{f('privacy')}</Link>)
          </span>
        </label>
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? t('creating') : t('createAccount')}
        </button>
      </form>
      <p className="auth-note">
        {v('authHaveAccount')} <Link href={`/${locale}/sign-in`}>{v('authLogin')}</Link>
      </p>
    </>
  );
}
