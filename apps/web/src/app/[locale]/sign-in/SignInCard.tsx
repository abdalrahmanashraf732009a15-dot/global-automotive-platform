'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { safeNext } from '@/lib/auth-next';
import { announceSessionChanged } from '@/components/session-state';
import { FieldError } from '@/components/ApprovedVisual';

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
  const [showPassword, setShowPassword] = useState(false);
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
          <span className="vv-input-wrap">
            <svg
              width="18"
              height="18"
              className="vv-ico"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <rect x="3" y="5.5" width="18" height="13" rx="2" />
              <path d="m3.5 7 8.5 6 8.5-6" />
            </svg>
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
          </span>
          {fieldErrors.email ? (
            <FieldError id="signin-email-error">{fieldErrors.email}</FieldError>
          ) : null}
        </label>
        <label className="auth-lab">
          <span>{t('password')}</span>
          <span className="vv-input-wrap">
            <svg
              width="18"
              height="18"
              className="vv-ico"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              aria-hidden="true"
              focusable="false"
            >
              <rect x="4.5" y="10.5" width="15" height="9.5" rx="2" />
              <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
            </svg>
            <input
              ref={passwordRef}
              type={showPassword ? 'text' : 'password'}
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
            <button
              type="button"
              className="vv-eye"
              aria-pressed={showPassword}
              aria-label={showPassword ? v('visualHidePassword') : v('visualShowPassword')}
              onClick={() => setShowPassword((x) => !x)}
            >
              <svg
                width="18"
                height="18"
                className="vv-ico"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
          </span>
          {fieldErrors.password ? (
            <FieldError id="signin-password-error">{fieldErrors.password}</FieldError>
          ) : null}
        </label>
        <p className="vv-forgot-row">
          <Link href={`/${locale}/recovery`}>{v('visualForgotPassword')}</Link>
        </p>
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
