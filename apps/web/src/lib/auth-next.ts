/** A `next` target is honoured only when it is a path on this site. */
export function safeNext(next: string | null, locale: string): string {
  if (next && next.startsWith(`/${locale}/`) && !next.startsWith('//')) return next;
  return `/${locale}/parts/sell`;
}
