/**
 * Role-set comparison for the users console.
 *
 * Saving roles is a sensitive write (it can grant `admin`), so the console
 * only offers it when the ticked set actually differs from the set the
 * server last reported — an unchanged save is a no-op that must not look
 * like a deliberate grant. Order never matters: roles are a set, and a
 * duplicate or unknown code makes the sets differ rather than passing
 * silently, so the confirmation step shows exactly what would be sent.
 */
export function sameRoleSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const rest = new Set(b);
  if (rest.size !== b.length) return false;
  for (const role of a) {
    if (!rest.delete(role)) return false;
  }
  return rest.size === 0;
}
