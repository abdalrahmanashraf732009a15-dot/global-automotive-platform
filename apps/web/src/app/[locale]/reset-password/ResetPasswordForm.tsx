'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Alert, Button, TextField } from '@gap/ui';

/**
 * One answer for every failure: an unknown, spent or expired link all read as "not valid or
 * expired", because the API answers one 400 for all of them and the form must not add a
 * distinction the server refused to make.
 */
export function ResetPasswordForm({ locale, token }: { locale: string; token: string }) {
  const t = useTranslations('reset' as never);
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/password-reset/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ token, password }),
      });
      if (res.status === 400) {
        setError(t('invalid' as never));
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

  if (done) {
    return (
      <>
        <Alert tone="success">{t('done' as never)}</Alert>
        <p>
          <Link href={`/${locale}/login`}>{t('back' as never)}</Link>
        </p>
      </>
    );
  }

  return (
    <form onSubmit={submit}>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <TextField
        label={t('password' as never)}
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        minLength={8}
        maxLength={128}
        autoComplete="new-password"
      />
      <Button type="submit" disabled={busy}>
        {busy ? t('saving' as never) : t('confirm' as never)}
      </Button>
    </form>
  );
}
