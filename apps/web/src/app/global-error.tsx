'use client';

import { useState } from 'react';

/**
 * The last boundary: it catches a failure in the root layout itself, where the
 * locale provider and the site chrome no longer exist. It has to render its own
 * <html> and <body>, and it cannot read translations (there is no provider at
 * this level), so it carries both languages inline.
 *
 * The language is the visitor's, taken from the locale the URL already carries
 * (`/ar/...` or `/en/...`). A fixed Arabic document told an English visitor the
 * page was Arabic, and screen readers read English copy with an Arabic voice.
 * Anything unrecognised, and the server render, is English: that is the site's
 * default locale.
 *
 * Its job is narrow: never show a white page, and always offer a way back.
 */

export type ErrorLocale = 'ar' | 'en';

export type ErrorCopy = {
  title: string;
  body: string;
  retry: string;
  home: string;
};

/* The wording is the site's own, copied from messages/{ar,en}.json -> states.*.
 * This boundary sits above the message catalogue, so it cannot read it at
 * runtime, but it must say exactly what the rest of the site says. */
const COPY: Record<ErrorLocale, ErrorCopy> = {
  ar: {
    title: 'حدث خطأ غير متوقع',
    body: 'لم تكتمل هذه الصفحة. إعادة المحاولة آمنة ولا تفقد أي شيء.',
    retry: 'إعادة المحاولة',
    home: 'العودة إلى الرئيسية',
  },
  en: {
    title: 'Something went wrong',
    body: 'This page did not finish loading. Retrying is safe and loses nothing.',
    retry: 'Try again',
    home: 'Back to home',
  },
};

/* The locale is the first path segment, and only the first one: `/ar` and
 * `/ar/cars` are Arabic, `/arena` is not a locale at all. */
const LOCALE_PREFIX = /^\/(ar|en)(\/|$)/;

/** The locale a path belongs to, defaulting to the site's default locale. */
export function localeFromPathname(pathname: string | null | undefined): ErrorLocale {
  if (typeof pathname !== 'string') return 'en';
  const match = LOCALE_PREFIX.exec(pathname);
  return match?.[1] === 'ar' ? 'ar' : 'en';
}

/** The writing direction a locale is read in. */
export function directionFor(locale: ErrorLocale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

/** The words this boundary shows in a locale. */
export function copyFor(locale: ErrorLocale): ErrorCopy {
  return COPY[locale];
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  /* This boundary only ever runs in the browser, so the first render can already
   * read the real path instead of flashing the default language. A server render
   * (no window) falls back to English. */
  const [locale] = useState<ErrorLocale>(() =>
    typeof window === 'undefined' ? 'en' : localeFromPathname(window.location.pathname),
  );
  const copy = copyFor(locale);
  const dir = directionFor(locale);

  return (
    <html lang={locale} dir={dir}>
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#F0F3F8',
          color: '#0B1B33',
          fontFamily: 'Inter, system-ui, sans-serif',
          padding: '24px',
        }}
      >
        <main style={{ maxWidth: 560, textAlign: 'center' }}>
          <h1 style={{ fontSize: 28, margin: '0 0 12px' }}>{copy.title}</h1>
          <p style={{ margin: '0 0 20px', lineHeight: 1.7 }}>{copy.body}</p>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 12,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <button
              type="button"
              onClick={() => reset()}
              style={{
                minHeight: 48,
                padding: '0 26px',
                border: 0,
                borderRadius: 999,
                background: '#1D6BFB',
                color: '#FFFFFF',
                font: '600 15px Inter, system-ui, sans-serif',
                cursor: 'pointer',
              }}
            >
              {copy.retry}
            </button>
            {/* A plain link, not the router: the failure may be in the tree the
                router lives in, so a full navigation is the reliable way home. */}
            <a
              href={`/${locale}`}
              style={{
                minHeight: 48,
                display: 'inline-flex',
                alignItems: 'center',
                padding: '0 22px',
                borderRadius: 999,
                border: '1px solid #C9D3E4',
                color: '#0B1B33',
                font: '600 15px Inter, system-ui, sans-serif',
                textDecoration: 'none',
              }}
            >
              {copy.home}
            </a>
          </div>
          <p style={{ marginTop: 16, fontSize: 12, color: '#5B6472' }}>
            {error.digest ? `ref: ${error.digest}` : ''}
          </p>
        </main>
      </body>
    </html>
  );
}
