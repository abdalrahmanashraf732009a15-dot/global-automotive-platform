'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Button, TextField } from '@gap/ui';

export function ResetPasswordForm({ locale, token }: { locale: string; token: string }) {
  const t = useTranslations('passwordReset' as never);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== repeat) {
      setError(t('mismatch' as never));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/password-reset/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ token, password }),
      });
      if (res.status === 400) {
        setError(t('tokenInvalid' as never));
        return;
      }
      if (!res.ok) {
        setError(t('failed' as never));
        return;
      }
      setDone(true);
    } catch {
      setError(t('failed' as never));
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <div>
        <Alert tone="info">{t('saved' as never)}</Alert>
        <p>
          <a href={`/${locale}/login`}>{t('backToLogin' as never)}</a>
        </p>
      </div>
    );

  return (
    <form onSubmit={submit} data-hydrated={hydrated ? 'true' : 'false'}>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <TextField
        label={t('newPassword' as never)}
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        autoComplete="new-password"
      />
      <TextField
        label={t('confirmPassword' as never)}
        type="password"
        value={repeat}
        onChange={(e) => setRepeat(e.target.value)}
        required
        autoComplete="new-password"
      />
      <Button type="submit" disabled={busy || !hydrated}>
        {busy ? t('saving' as never) : t('save' as never)}
      </Button>
    </form>
  );
}
