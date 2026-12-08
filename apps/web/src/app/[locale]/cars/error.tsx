'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/**
 * The catalogue's error boundary.
 *
 * With the API down, /cars answered HTTP 500 and the visitor got a blank white
 * body: no heading, no sentence, nothing to act on (measured on a 390 px phone,
 * both locales). This is the whole screen in that case: one sentence and one
 * control, in the page's own language.
 *
 * The two strings are inline rather than through next-intl on purpose. The
 * layout hands the browser a trimmed message subset to keep the payload down,
 * and an error boundary that depends on a namespace having been shipped would
 * break exactly when everything else has already broken.
 */
export default function CarsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const pathname = usePathname() ?? '';
  const ar = pathname.split('/')[1] === 'ar';
  useEffect(() => {
    // The failure still reaches the console (and so the monitoring that reads it);
    // what changes is that the visitor is no longer shown a white page.
    console.error('cars route failed', error);
  }, [error]);
  return (
    <div className="wrap page" role="alert" data-cars-error="1">
      <h1>{ar ? 'تعذّر تحميل الكتالوج' : "We can't load the catalogue right now."}</h1>
      <p style={{ marginTop: 16 }}>
        <button type="button" className="btn" onClick={() => reset()}>
          {ar ? 'جرّب مرة أخرى' : 'Try again'}
        </button>
      </p>
    </div>
  );
}
