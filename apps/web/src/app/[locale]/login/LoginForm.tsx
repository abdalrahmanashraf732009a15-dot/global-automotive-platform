'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Alert, Button, TextField } from '@gap/ui';

export function LoginForm({ locale }: { locale: string }) {
  const t = useTranslations('admin.login' as never);
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  // Until React has hydrated this form, clicking submit makes the browser do a native
  // GET submit of the form: the handler never runs, so no request is made, no error is
  // shown, and the email and password end up in the URL. Keep the button disabled until
  // the handler is actually attached, and mark the form so tests can wait for it.
  const [hydrated, setHydrated] = useState(false);
  const [show, setShow] = useState(false);
  useEffect(() => setHydrated(true), []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: { email?: string; password?: string } = {};
    if (!email.trim()) errors.email = t('emailRequired' as never);
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      errors.email = t('emailInvalid' as never);
    if (!password) errors.password = t('passwordRequired' as never);
    setFieldErrors(errors);
    if (errors.email || errors.password) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        setError(t('failed' as never));
        return;
      }
      router.push(`/${locale}/admin`);
      router.refresh();
    } catch {
      // Network failure / API unreachable: show the same error instead of
      // leaving the form silent.
      setError(t('failed' as never));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} data-hydrated={hydrated ? 'true' : 'false'} noValidate>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <TextField
        label={t('email' as never)}
        type="email"
        value={email}
        error={fieldErrors.email}
        onChange={(e) => {
          setEmail(e.target.value);
          setFieldErrors((f) => ({ ...f, email: undefined }));
        }}
        required
        autoComplete="username"
      />
      <TextField
        label={t('password' as never)}
        type={show ? 'text' : 'password'}
        value={password}
        error={fieldErrors.password}
        onChange={(e) => {
          setPassword(e.target.value);
          setFieldErrors((f) => ({ ...f, password: undefined }));
        }}
        required
        autoComplete="current-password"
      />
      <button type="button" className="auth-show" onClick={() => setShow((v) => !v)}>
        {show ? t('hide' as never) : t('show' as never)}
      </button>
      <Button type="submit" disabled={busy || !hydrated}>
        {busy ? t('signingIn' as never) : t('signIn' as never)}
      </Button>
    </form>
  );
}
