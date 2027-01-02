'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Footer newsletter: POST /api/newsletter writes newsletter_subscriptions.
 * Success is only shown after the server accepts it.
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
  const emailRef = useRef<HTMLInputElement>(null);
  /* Until React has hydrated, a native submit would reload the page and
     wipe what was typed (and a GET form could put the address in the
     URL). Keep submit disabled until the handler is attached — the
     sign-in pattern — and adopt anything typed or autofilled before
     hydration instead of resetting it. */
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (emailRef.current?.value) setEmail(emailRef.current.value);
    setHydrated(true);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!hydrated || state === 'busy') return;
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setState('invalid');
      return;
    }
    setState('busy');
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ email: value }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setState('ok');
      setEmail('');
    } catch {
      setState('err');
    }
  }

  const errorId = 'footer-newsletter-error';
  const hasError = state === 'err' || state === 'invalid';

  return (
    <form
      className="news-form"
      method="post"
      onSubmit={submit}
      data-hydrated={hydrated ? 'true' : 'false'}
      noValidate
    >
      <label className="news-label" htmlFor="footer-newsletter-email">
        {labels.title}
      </label>
      <div className="news-row">
        <input
          ref={emailRef}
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
          aria-describedby={hasError ? errorId : undefined}
        />
        {/* The busy button keeps its real name (the submit label) with
            aria-busy, instead of an ellipsis a screen reader cannot
            name. */}
        <button
          type="submit"
          className="btn primary"
          disabled={!hydrated || state === 'busy'}
          aria-busy={state === 'busy'}
        >
          {labels.submit}
        </button>
      </div>
      {state === 'ok' ? (
        <p className="news-msg is-ok" role="status">
          {labels.ok}
        </p>
      ) : null}
      {hasError ? (
        <p className="news-msg is-err" id={errorId} role="alert">
          {state === 'invalid' ? labels.invalid : labels.err}
        </p>
      ) : null}
    </form>
  );
}
