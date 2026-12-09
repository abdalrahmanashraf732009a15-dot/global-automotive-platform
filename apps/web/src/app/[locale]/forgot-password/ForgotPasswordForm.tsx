'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Button, TextField } from '@gap/ui';

export function ForgotPasswordForm({ locale }: { locale: string }) {
  const t = useTranslations('passwordReset' as never);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A click before hydration would submit the form natively and put the address in the URL.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/password-reset/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ email }),
      });
      if (res.status === 400) {
        setError(t('invalidEmail' as never));
        return;
      }
      if (!res.ok) {
        setError(t('failed' as never));
        return;
      }
      setSent(true);
    } catch {
      setError(t('failed' as never));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} data-hydrated={hydrated ? 'true' : 'false'}>
      {error ? <Alert tone="error">{error}</Alert> : null}
      {sent ? <Alert tone="info">{t('sent' as never)}</Alert> : null}
      <TextField
        label={t('email' as never)}
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        autoComplete="username"
      />
      <Button type="submit" disabled={busy || !hydrated || sent}>
        {busy ? t('sending' as never) : t('send' as never)}
      </Button>
      <p>
        <a href={`/${locale}/login`}>{t('backToLogin' as never)}</a>
      </p>
    </form>
  );
}
