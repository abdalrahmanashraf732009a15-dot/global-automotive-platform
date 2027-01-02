'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { safeNext } from '@/lib/auth-next';
import { announceSessionChanged } from '@/components/session-state';

/** The card half of the public sign-in screen: a real form against
 *  /api/auth/login (the same session the dealer parts flow uses).
 *  Sign-in only — creating an account is the separate /sign-up page,
 *  linked below («ما عندكش حساب؟ إنشاء حساب»), never a stacked tab. */
export function SignInCard({
  locale,
  registrationOpen = false,
}: {
  locale: string;
  registrationOpen?: boolean;
}) {
  const t = useTranslations('pages.signIn');
  const v = useTranslations('vision');
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  /* Until React has hydrated, a native submit would reload the page and
     wipe what was typed (and a GET form could put credentials in the
     URL). Keep submit disabled until the handler is attached — the
     LoginForm pattern — and adopt anything typed or autofilled before
     hydration instead of resetting it. */
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (emailRef.current?.value) setEmail(emailRef.current.value);
    if (passwordRef.current?.value) setPassword(passwordRef.current.value);
    setHydrated(true);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const errors: { email?: string; password?: string } = {};
    if (!email.trim()) errors.email = t('emailRequired');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = t('emailInvalid');
    if (!password) errors.password = t('passwordRequired');
    setFieldErrors(errors);
    if (errors.email || errors.password) {
      (errors.email ? emailRef : passwordRef).current?.focus();
      return;
    }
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
        setBusy(false);
        return;
      }
      /* Success: busy stays on until this page is left. Re-enabling the
         button while the navigation is still in flight let a second
         press submit the same credentials again. */
      announceSessionChanged();
      router.push(safeNext(new URLSearchParams(window.location.search).get('next'), locale));
      router.refresh();
    } catch {
      setError(t('failed'));
      setBusy(false);
    }
  }

  return (
    <>
      <form
        className="auth-form"
        method="post"
        onSubmit={submit}
        aria-describedby="signin-note"
        data-hydrated={hydrated ? 'true' : 'false'}
        noValidate
      >
        {error ? (
          <p className="auth-error" role="alert">
            {error}
          </p>
        ) : null}
        <label className="auth-lab">
          <span>{t('email')}</span>
          <input
            ref={emailRef}
            type="email"
            autoComplete="username"
            required
            aria-invalid={!!fieldErrors.email}
            aria-describedby={fieldErrors.email ? 'signin-email-error' : undefined}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setFieldErrors((f) => ({ ...f, email: undefined }));
            }}
          />
          {fieldErrors.email ? (
            <span className="auth-field-error" id="signin-email-error" role="alert">
              {fieldErrors.email}
            </span>
          ) : null}
        </label>
        <label className="auth-lab">
          <span>{t('password')}</span>
          <input
            ref={passwordRef}
            type="password"
            autoComplete="current-password"
            required
            aria-invalid={!!fieldErrors.password}
            aria-describedby={fieldErrors.password ? 'signin-password-error' : undefined}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setFieldErrors((f) => ({ ...f, password: undefined }));
            }}
          />
          {fieldErrors.password ? (
            <span className="auth-field-error" id="signin-password-error" role="alert">
              {fieldErrors.password}
            </span>
          ) : null}
        </label>
        <button type="submit" className="btn primary" disabled={busy || !hydrated}>
          {busy ? t('signingIn') : t('submit')}
        </button>
      </form>
      <p className="auth-note" id="signin-note">
        {t('note')}
      </p>
      {registrationOpen ? (
        <p className="auth-switch">
          {v('authNoAccount')} <Link href={`/${locale}/sign-up`}>{v('authCreateAccount')}</Link>
        </p>
      ) : null}
      <p className="auth-foot">
        <Link href={`/${locale}/cars`}>{t('back')}</Link>
      </p>
    </>
  );
}
