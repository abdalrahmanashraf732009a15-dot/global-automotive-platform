/**
 * A `next` target is honoured only when it is a path on this site.
 * Without one (or with an unsafe one) sign-in lands on the account page —
 * never on sell-a-part, which is a dealer task, not a default home.
 */
export function safeNext(next: string | null, locale: string): string {
  if (next && next.startsWith(`/${locale}/`) && !next.startsWith('//')) {
    /* Never land back on an auth page: signing in to return to the
       sign-in form is a loop, not a destination. */
    const path = next.split(/[?#]/)[0];
    const authPages = ['sign-in', 'sign-up', 'login'].map((page) => `/${locale}/${page}`);
    if (!authPages.includes(path)) return next;
  }
  return `/${locale}/account`;
}
