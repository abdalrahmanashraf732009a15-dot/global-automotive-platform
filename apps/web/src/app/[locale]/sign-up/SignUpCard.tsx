'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { safeNext } from '@/lib/auth-next';
import { announceSessionChanged } from '@/components/session-state';
import { FieldError, LockIcon } from '@/components/ApprovedVisual';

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
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
    confirm?: string;
    agree?: string;
  }>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const agreeRef = useRef<HTMLInputElement>(null);
  /* Until React has hydrated, a native submit would reload the page and
     wipe what was typed (and a GET form could put credentials in the
     URL). Keep submit disabled until the handler is attached — the
     LoginForm pattern — and adopt anything typed or autofilled before
     hydration instead of resetting it. */
  const [hydrated, setHydrated] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  useEffect(() => {
    if (nameRef.current?.value) setFullName(nameRef.current.value);
    if (emailRef.current?.value) setEmail(emailRef.current.value);
    if (passwordRef.current?.value) setPassword(passwordRef.current.value);
    if (confirmRef.current?.value) setConfirm(confirmRef.current.value);
    if (agreeRef.current?.checked) setAgree(true);
    setHydrated(true);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const errors: typeof fieldErrors = {};
    if (!email.trim()) errors.email = t('emailRequired');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = t('emailInvalid');
    if (!password) errors.password = t('passwordRequired');
    else if (password.length < 10) errors.password = t('passwordTooShort');
    if (password && password !== confirm) errors.confirm = t('passwordMismatch');
    if (!agree) errors.agree = t('agreeRequired');
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      (errors.email
        ? emailRef
        : errors.password
          ? passwordRef
          : errors.confirm
            ? confirmRef
            : agreeRef
      ).current?.focus();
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
        setBusy(false);
        return;
      }
      /* Success: busy stays on until this page is left, like sign-in —
         re-enabling during navigation let a second press register
         again and report the email as taken. */
      announceSessionChanged();
      router.push(safeNext(new URLSearchParams(window.location.search).get('next'), locale));
      router.refresh();
    } catch {
      setError(t('failed'));
      setBusy(false);
    }
  }

  if (closed) {
    return (
      <>
        <div className="auth-closed">
          <h3>
            <LockIcon /> {t('closedTitle')}
          </h3>
          <p>{t('closedBody')}</p>
        </div>
        <form
          className="auth-form vv-disabled-form"
          aria-disabled="true"
          onSubmit={(e) => e.preventDefault()}
        >
          <fieldset disabled>
            <label className="auth-lab">
              <span>{t('fullName')}</span>
              <input type="text" autoComplete="name" />
            </label>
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
                <input type="email" autoComplete="email" />
              </span>
            </label>
            <label className="auth-lab">
              <span>{t('password')}</span>
              <input type="password" autoComplete="new-password" />
            </label>
            <label className="auth-lab">
              <span>{t('confirmPassword')}</span>
              <input type="password" autoComplete="new-password" />
            </label>
            <button type="submit" className="btn primary">
              {t('createAccount')}
            </button>
          </fieldset>
        </form>
        <p className="auth-note">
          {v('authHaveAccount')} <Link href={`/${locale}/sign-in`}>{v('authLogin')}</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <form
        className="auth-form"
        method="post"
        onSubmit={submit}
        data-hydrated={hydrated ? 'true' : 'false'}
        noValidate
      >
        {error ? (
          <p className="auth-error" role="alert">
            {error}
          </p>
        ) : null}
        <label className="auth-lab">
          <span>{t('fullName')}</span>
          <input
            ref={nameRef}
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
            ref={emailRef}
            type="email"
            autoComplete="email"
            required
            aria-invalid={!!fieldErrors.email}
            aria-describedby={fieldErrors.email ? 'signup-email-error' : undefined}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setFieldErrors((f) => ({ ...f, email: undefined }));
            }}
          />
          {fieldErrors.email ? (
            <FieldError id="signup-email-error">{fieldErrors.email}</FieldError>
          ) : null}
        </label>
        <label className="auth-lab">
          <span>
            {t('password')} — {t('passwordHint')}
          </span>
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
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={128}
              aria-invalid={!!fieldErrors.password}
              aria-describedby={fieldErrors.password ? 'signup-password-error' : undefined}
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
            <FieldError id="signup-password-error">{fieldErrors.password}</FieldError>
          ) : null}
        </label>
        <label className="auth-lab">
          <span>{t('confirmPassword')}</span>
          <input
            ref={confirmRef}
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            maxLength={128}
            aria-invalid={!!fieldErrors.confirm}
            aria-describedby={fieldErrors.confirm ? 'signup-confirm-error' : undefined}
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              setFieldErrors((f) => ({ ...f, confirm: undefined }));
            }}
          />
          {fieldErrors.confirm ? (
            <FieldError id="signup-confirm-error">{fieldErrors.confirm}</FieldError>
          ) : null}
        </label>
        <label className="auth-remember">
          <input
            ref={agreeRef}
            type="checkbox"
            checked={agree}
            aria-invalid={!!fieldErrors.agree}
            aria-describedby={fieldErrors.agree ? 'signup-agree-error' : undefined}
            onChange={(e) => {
              setAgree(e.target.checked);
              setFieldErrors((f) => ({ ...f, agree: undefined }));
            }}
          />
          <span>
            {t('agree')} (<Link href={`/${locale}/terms`}>{f('terms')}</Link> ·{' '}
            <Link href={`/${locale}/privacy`}>{f('privacy')}</Link>)
          </span>
        </label>
        {fieldErrors.agree ? (
          <FieldError id="signup-agree-error">{fieldErrors.agree}</FieldError>
        ) : null}
        <button type="submit" className="btn primary" disabled={busy || !hydrated}>
          {busy ? t('creating') : t('createAccount')}
        </button>
      </form>
      <p className="auth-note">
        {v('authHaveAccount')} <Link href={`/${locale}/sign-in`}>{v('authLogin')}</Link>
      </p>
    </>
  );
}
