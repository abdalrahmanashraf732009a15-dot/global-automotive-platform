'use client';
import { useState } from 'react';

/**
 * Footer newsletter. There is no newsletter table yet, so a subscription is
 * recorded through the site's real contact channel (POST /api/contact, which
 * writes a contact_messages row) with a newsletter subject — the request is
 * stored and handled, never silently dropped. Success is only shown after
 * the server accepts it.
 */
export function NewsletterForm({
  labels,
}: {
  labels: {
    title: string;
    placeholder: string;
    submit: string;
    ok: string;
    err: string;
    invalid: string;
  };
}) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'err' | 'invalid'>('idle');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setState('invalid');
      return;
    }
    setState('busy');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          name: value.split('@')[0].slice(0, 120) || 'VISION',
          email: value,
          subject: 'VISION newsletter subscription',
          body: 'Newsletter subscription request from the site footer.',
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setState('ok');
      setEmail('');
    } catch {
      setState('err');
    }
  }

  return (
    <form className="news-form" onSubmit={submit} noValidate>
      <label className="news-label" htmlFor="footer-newsletter-email">
        {labels.title}
      </label>
      <div className="news-row">
        <input
          id="footer-newsletter-email"
          type="email"
          autoComplete="email"
          placeholder={labels.placeholder}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (state !== 'busy') setState('idle');
          }}
          aria-invalid={state === 'invalid'}
        />
        <button type="submit" className="btn primary" disabled={state === 'busy'}>
          {state === 'busy' ? '…' : labels.submit}
        </button>
      </div>
      {state === 'ok' ? (
        <p className="news-msg is-ok" role="status">
          {labels.ok}
        </p>
      ) : null}
      {state === 'err' ? (
        <p className="news-msg is-err" role="alert">
          {labels.err}
        </p>
      ) : null}
      {state === 'invalid' ? (
        <p className="news-msg is-err" role="alert">
          {labels.invalid}
        </p>
      ) : null}
    </form>
  );
}
