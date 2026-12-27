'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';

/**
 * The Sign Up half of the public sign-in screen (META-016 section 5, template 19).
 *
 * It is a real form: it posts to `/api/auth/register`, which forwards to the API,
 * which refuses with 403 REGISTRATION_CLOSED unless `PUBLIC_REGISTRATION=open`.
 * The form is only drawn when the page has read that flag as open, so the closed
 * state is not a disabled field pretending to be a control.
 */
export function SignUpForm({ locale: _locale }: { locale: string }) {
  const t = useTranslations('pages.signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError(t('signupForm.failed'));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ email, password }),
      });
      if (res.status === 201) {
        setDone(true);
        return;
      }
      if (res.status === 409) setError(t('signupForm.exists'));
      else if (res.status === 403) setError(t('signupForm.closed'));
      else setError(t('signupForm.failed'));
    } catch {
      setError(t('signupForm.failed'));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="auth-closed">
        <h3>{t('signupTitle')}</h3>
        <p>{t('signupForm.created')}</p>
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      <label className="auth-lab">
        <span>{t('email')}</span>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="username"
          dir="ltr"
        />
      </label>
      <label className="auth-lab">
        <span>{t('password')}</span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={12}
          autoComplete="new-password"
        />
        <small>{t('signupForm.passwordHint')}</small>
      </label>
      <label className="auth-lab">
        <span>{t('signupForm.confirm')}</span>
        <input
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          minLength={12}
          autoComplete="new-password"
        />
      </label>
      <button type="submit" className="btn primary" disabled={busy}>
        {busy ? t('signupForm.creating') : t('signupForm.create')}
      </button>
      {/* What is true of an open review build: the accounts are real in this
          database and nowhere else. The closed-build sentence would contradict the
          form it sits under. */}
      <p className="auth-note">{t('signupForm.noteOpen')}</p>
    </form>
  );
}
