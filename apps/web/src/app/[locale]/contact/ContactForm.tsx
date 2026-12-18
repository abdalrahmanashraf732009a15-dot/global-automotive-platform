'use client';
import { useEffect, useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Button, TextField } from '@gap/ui';

/**
 * The contact form. It posts to /api/contact, which forwards to the API's POST
 * /contact; nothing here talks to the API directly, so the API's address stays
 * server-side and the request carries the CSRF header the proxy requires.
 *
 * The message body is a textarea rather than the shared TextField (that component is
 * an input); it keeps the same .gap-field / .gap-input classes so it looks like the
 * fields beside it without a second set of styles.
 */
export function ContactForm() {
  const t = useTranslations('pages.contact.form' as never);
  const bodyId = useId();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  // Until React has hydrated this form, a click on submit makes the browser do a
  // native GET submit: no handler runs, no request is made, and the typed message
  // ends up in the URL. Keep the button disabled until the handler is attached.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    setError(null);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          name,
          email,
          ...(subject.trim() ? { subject } : {}),
          body,
        }),
      });
      if (res.status === 201) {
        setState('sent');
        setName('');
        setEmail('');
        setSubject('');
        setBody('');
        return;
      }
      setState('idle');
      setError(res.status === 429 ? t('limited' as never) : t('failed' as never));
    } catch {
      // Network failure: the same message, rather than a form that says nothing.
      setState('idle');
      setError(t('failed' as never));
    }
  };

  if (state === 'sent')
    return (
      <div className="contact-form">
        <Alert tone="info">{t('sent' as never)}</Alert>
      </div>
    );

  return (
    <form className="contact-form" onSubmit={submit} data-hydrated={hydrated ? 'true' : 'false'}>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <TextField
        label={t('name' as never)}
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        maxLength={120}
        autoComplete="name"
      />
      <TextField
        label={t('email' as never)}
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        maxLength={320}
        autoComplete="email"
        dir="ltr"
      />
      <TextField
        label={t('subject' as never)}
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        maxLength={160}
      />
      <div className="gap-field">
        <label htmlFor={bodyId}>{t('message' as never)}</label>
        <textarea
          id={bodyId}
          className="gap-input"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
          maxLength={4000}
          rows={6}
        />
      </div>
      <Button type="submit" disabled={state === 'sending' || !hydrated}>
        {state === 'sending' ? t('sending' as never) : t('send' as never)}
      </Button>
    </form>
  );
}
