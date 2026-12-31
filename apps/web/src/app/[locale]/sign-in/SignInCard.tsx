'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslations } from 'next-intl';

/** A `next` target is honoured only when it is a path on this site. */
export function safeNext(next: string | null, locale: string): string {
  if (next && next.startsWith(`/${locale}/`) && !next.startsWith('//')) return next;
  return `/${locale}/parts/sell`;
}

/** The card half of the public sign-in screen: a real form against
 *  /api/auth/login (the same session the dealer parts flow uses).
 *  Sign-in only — creating an account is the separate /sign-up page,
 *  linked below («ما عندكش حساب؟ إنشاء حساب»), never a stacked tab. */
export function SignInCard({ locale }: { locale: string }) {
  const t = useTranslations('pages.signIn');
  const v = useTranslations('vision');
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (!res.ok) {
        setError(res.status === 429 ? t('limited') : t('failed'));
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

  return (
    <>
      <form className="auth-form" onSubmit={submit} aria-describedby="signin-note">
        {error ? (
          <p className="auth-error" role="alert">
            {error}
          </p>
        ) : null}
        <label className="auth-lab">
          <span>{t('email')}</span>
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="auth-lab">
          <span>{t('password')}</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? t('signingIn') : t('submit')}
        </button>
      </form>
      <p className="auth-note" id="signin-note">
        {t('note')}
      </p>
      <p className="auth-switch">
        {v('authNoAccount')} <Link href={`/${locale}/sign-up`}>{v('authCreateAccount')}</Link>
      </p>
      <p className="auth-foot">
        <Link href={`/${locale}/cars`}>{t('back')}</Link>
      </p>
    </>
  );
}
