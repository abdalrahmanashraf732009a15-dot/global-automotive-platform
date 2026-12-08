'use client';

import { usePathname } from 'next/navigation';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';

/**
 * The last resort: an error thrown by the root layout itself, or anywhere above the
 * locale layout. This replaces the whole document, so there is no `NextIntlClientProvider`
 * above it and no `useTranslations` to call; the strings still come from the message
 * files (so the parity, placeholder and dialect tests cover them) and are picked by
 * the locale in the URL.
 *
 * The styles are inline copies of the tokens, not classes: the root layout is what
 * imports `tokens.css` and `globals.css`, and it is not rendered when this page is.
 * The values are the WERKS palette from `packages/ui/src/tokens.css` (bg #0b0c0d,
 * fg #f3f3f1 17.62:1, dim #8c9299 6.23:1, accent #e5430f 4.79:1) and the geometry
 * is the set's: square corners, 8px steps, display font for the heading. Same reason
 * as the locale error: the design set has no error state, so this stays plain.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const pathname = usePathname();
  const locale = pathname?.startsWith('/en') ? 'en' : 'ar';
  const s = (locale === 'ar' ? ar : en).errors;
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <body style={{ margin: 0, background: '#0b0c0d', color: '#f3f3f1' }}>
        <main
          style={{
            maxWidth: '640px',
            margin: '0 auto',
            padding: '88px 24px',
            fontFamily: "'Inter', system-ui, sans-serif",
            textAlign: locale === 'ar' ? 'right' : 'left',
          }}
        >
          <p style={{ margin: '0 0 8px', fontSize: '12px', letterSpacing: '0.16em', color: '#8c9299' }}>
            {s.kicker}
          </p>
          <h1
            style={{
              margin: 0,
              fontFamily: "'Barlow Condensed', 'Noto Kufi Arabic', sans-serif",
              fontSize: 'clamp(28px, 5vw, 40px)',
              lineHeight: 1.1,
            }}
          >
            {s.title}
          </h1>
          <p style={{ margin: '16px 0 0', fontSize: '16px', lineHeight: 1.7, color: '#f3f3f1' }}>{s.body}</p>
          <p style={{ margin: '24px 0 0', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                border: 0,
                background: '#e5430f',
                color: '#0b0c0d',
                padding: '12px 20px',
                font: 'inherit',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {s.retry}
            </button>
            <a
              href={`/${locale}/cars`}
              style={{ border: '1px solid rgba(255,255,255,0.2)', color: '#f3f3f1', padding: '12px 20px', textDecoration: 'none' }}
            >
              {s.catalog}
            </a>
          </p>
          <p style={{ margin: '24px 0 0', fontSize: '14px', color: '#8c9299' }}>{s.hint}</p>
        </main>
      </body>
    </html>
  );
}
