'use client';

/**
 * The last boundary: it catches a failure in the root layout itself, where the
 * locale provider and the site chrome no longer exist. It has to render its own
 * <html> and <body>, and it cannot read translations (there is no provider at
 * this level), so it carries both languages inline.
 *
 * Its job is narrow: never show a white page, and always offer a reload.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ar" dir="rtl">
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
          <h1 style={{ fontSize: 28, margin: '0 0 12px' }}>حدث خطأ غير متوقع</h1>
          <p style={{ margin: '0 0 8px', lineHeight: 1.7 }}>
            لم تكتمل الصفحة. إعادة المحاولة آمنة ولا تفقد أي شيء.
          </p>
          <p lang="en" dir="ltr" style={{ margin: '0 0 20px', lineHeight: 1.7 }}>
            Something went wrong. Retrying is safe and loses nothing.
          </p>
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
            إعادة المحاولة / Try again
          </button>
          <p style={{ marginTop: 16, display: 'flex', gap: 16, justifyContent: 'center' }}>
            <a href="/ar" style={{ color: '#266AE9', fontWeight: 600 }}>
              الصفحة الرئيسية
            </a>
            <a href="/en" lang="en" dir="ltr" style={{ color: '#266AE9', fontWeight: 600 }}>
              Home
            </a>
          </p>
          <p style={{ marginTop: 16, fontSize: 12, color: '#5B6472' }}>
            {error.digest ? `ref: ${error.digest}` : ''}
          </p>
        </main>
      </body>
    </html>
  );
}
