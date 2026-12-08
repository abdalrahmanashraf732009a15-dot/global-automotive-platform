import { notFound } from 'next/navigation';

/**
 * A route that throws, so the error state can be tested where it happens.
 *
 * An error boundary cannot be exercised by mocking the browser: the throw has to
 * happen on the server, during a render. Pointing a test at a real page and stopping
 * the API is not enough either, because those pages are statically generated with
 * `revalidate`, and a failure during on-demand generation returns the framework's own
 * 500 before React's boundary is involved (measured: `cars/[id]` with an id that was
 * not prerendered, API stopped).
 *
 * So this route exists for the test, and only for the test. With GAP_ERROR_PROBE unset
 * (the default everywhere, including production) it calls notFound() and behaves
 * exactly like any unknown URL. With GAP_ERROR_PROBE=1 it throws, and the locale's
 * error boundary renders, which is what e2e/error-state.spec.ts asserts.
 */
export const dynamic = 'force-dynamic';

export default function ErrorProbe(): never {
  if (process.env.GAP_ERROR_PROBE !== '1') notFound();
  throw new Error('error-state probe');
}
