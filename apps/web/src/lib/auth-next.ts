/**
 * A `next` target is honoured only when it is a path on this site.
 * Without one (or with an unsafe one) sign-in lands on the account page —
 * never on sell-a-part, which is a dealer task, not a default home.
 */
export function safeNext(next: string | null, locale: string): string {
  if (next && next.startsWith(`/${locale}/`) && !next.startsWith('//')) return next;
  return `/${locale}/account`;
}
