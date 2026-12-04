'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Button, TextField } from '@gap/ui';

export function LoginForm({ locale }: { locale: string }) {
  const t = useTranslations('admin.login' as never);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      // Full navigation, not router.push: the session cookies were just set on the
      // login response, and a client-side transition can reach the server before the
      // browser has committed them (seen on WebKit, where /ar/admin then bounces back
      // to /ar/login). A document request always carries the committed cookies.
      window.location.assign(`/${locale}/admin`);
    } catch {
      // Network failure / API unreachable: show the same error instead of
      // leaving the form silent.
      setError(t('failed' as never));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <TextField
        label={t('email' as never)}
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        autoComplete="username"
      />
      <TextField
        label={t('password' as never)}
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        autoComplete="current-password"
      />
      <Button type="submit" disabled={busy}>
        {busy ? t('signingIn' as never) : t('signIn' as never)}
      </Button>
    </form>
  );
}
