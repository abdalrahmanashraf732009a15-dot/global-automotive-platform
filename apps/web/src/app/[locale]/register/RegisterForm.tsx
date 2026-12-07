'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Button, TextField } from '@gap/ui';

/**
 * The create-account form. The API this site talks to has no registration endpoint yet
 * (auth exposes login, refresh and logout only, and the admin surface can change roles
 * but not create an account), so this form does not post anywhere: it says so plainly
 * instead of accepting a password into a request that cannot succeed. The screen is
 * ready for that endpoint - swap the handler for the fetch when it exists.
 */
export function RegisterForm({ locale }: { locale: string }) {
  const t = useTranslations('register' as never);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setNotice(t('mismatch' as never));
      return;
    }
    setNotice(t('unavailable' as never));
  };

  return (
    <>
      <p className="auth-notice" role="note">
        {t('unavailable' as never)}
      </p>
      <form className="auth-form" onSubmit={submit} data-hydrated={hydrated ? 'true' : 'false'}>
        {notice && notice !== t('unavailable' as never) ? (
          <Alert tone="error">{notice}</Alert>
        ) : null}
        <TextField
          label={t('name' as never)}
          placeholder={t('name' as never)}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoComplete="name"
        />
        <TextField
          label={t('email' as never)}
          placeholder={t('email' as never)}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="username"
        />
        <TextField
          label={t('password' as never)}
          placeholder={t('password' as never)}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="new-password"
        />
        <TextField
          label={t('confirm' as never)}
          placeholder={t('confirm' as never)}
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          autoComplete="new-password"
        />
        <Button type="submit" disabled={!hydrated}>
          {t('submit' as never)}
        </Button>
        {/* locale is part of the form's identity: the page it returns to is the same
            language the visitor was reading. */}
        <input type="hidden" name="locale" value={locale} readOnly />
      </form>
    </>
  );
}
