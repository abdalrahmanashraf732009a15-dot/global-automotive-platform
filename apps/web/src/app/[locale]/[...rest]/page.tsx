import { notFound } from 'next/navigation';

/**
 * Any path under a locale that no real route matches.
 *
 * Without it, Next answers an unmatched URL with its own built-in page: white
 * background, English "This page could not be found.", no header, no footer and
 * no RTL. The catch-all exists only to hand the request to the locale's
 * not-found boundary, so the 404 is the site's own page inside the site's own
 * layout. Real routes are matched before a catch-all, so this never shadows one.
 *
 * The status this answers with is the whole reason the locale segment no longer
 * has a `loading.tsx`. A loading file is a Suspense boundary around the whole
 * segment, so the shell was flushed as 200 before this page could throw, and
 * `notFound()` could only swap the body: `/ar/no-such-page` and
 * `/en/cars/<unknown-id>` both answered 200 with the 404 page inside them, which
 * is a soft 404 to every crawler. Measured: with the boundary in place 200, with
 * it removed 404. Every route under `[locale]` is prerendered at build (the
 * `next build` table marks them all static), so the boundary was not holding a
 * skeleton back on a hard load; it only replaced the previous page during a soft
 * navigation. A correct status on every unknown URL is worth more than that, and
 * a route that does start streaming server work should carry its own
 * `loading.tsx` in its own segment rather than one for the whole locale.
 */
export default function CatchAll(): never {
  notFound();
}
