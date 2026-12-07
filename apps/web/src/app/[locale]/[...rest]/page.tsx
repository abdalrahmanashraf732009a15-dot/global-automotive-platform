import { notFound } from 'next/navigation';

/**
 * Any path under a locale that no real route matches.
 *
 * Without it, Next answers an unmatched URL with its own built-in page: white
 * background, English "This page could not be found.", no header, no footer and
 * no RTL. The catch-all exists only to hand the request to the locale's
 * not-found boundary, so the 404 is the site's own page inside the site's own
 * layout. Real routes are matched before a catch-all, so this never shadows one.
 */
export default function CatchAll(): never {
  notFound();
}
