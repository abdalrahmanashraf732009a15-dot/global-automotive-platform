'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Alert, Button, TextField } from '@gap/ui';

/**
 * The answer never says whether the address has an account: the proxy route answers 202
 * for every well-formed address, and this form prints one message for all of them. A
 * validation error (a malformed address) is the only different answer, and it is about the
 * address's shape, not about an account.
 */
export function ForgotPasswordForm({ locale }: { locale: string }) {
  const t = useTranslations('reset' as never);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
        setError(t('malformed' as never));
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

  if (sent) {
    return (
      <>
        <Alert tone="success">{t('accepted' as never)}</Alert>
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
        label={t('email' as never)}
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        autoComplete="email"
      />
      <Button type="submit" disabled={busy}>
        {busy ? t('sending' as never) : t('send' as never)}
      </Button>
      <p>
        <Link href={`/${locale}/login`}>{t('back' as never)}</Link>
      </p>
    </form>
  );
}
