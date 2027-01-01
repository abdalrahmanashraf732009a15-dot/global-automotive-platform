/**
 * Which connection string the display-state reader uses.
 *
 * The decision is made on the deployment environment, not on the phase the code is
 * configured for: `VERCEL_ENV=preview` is what makes a deployment a preview, and a preview
 * reads its own database and nothing else. A missing or stale phase value therefore cannot
 * fall the reader back to the production name — the environment decides, and it is Vercel
 * that sets it.
 *
 * Outside a preview the behaviour is exactly what it was before this file existed: the
 * reader uses `DATABASE_URL`, and a second name present next to it changes nothing.
 *
 * Pure on purpose: the decision is testable without a database driver, and the reader in
 * image-display-db.ts only asks it which URL to use.
 */
export type DisplayDbUrlDecision =
  { ok: true; url: string; source: 'preview' | 'production' } | { ok: false; reason: string };

function present(value: string | undefined): boolean {
  return (value ?? '').trim().length > 0;
}

export function resolveDisplayDbUrl(env: Record<string, string | undefined>): DisplayDbUrlDecision {
  const previewDeployment = (env.VERCEL_ENV ?? '').trim().toLowerCase() === 'preview';
  const productionUrl = env.DATABASE_URL;
  const previewUrl = env.PREVIEW_DATABASE_URL;

  if (previewDeployment) {
    if (present(productionUrl)) {
      return {
        ok: false,
        reason:
          'a preview deployment carries DATABASE_URL, so the reader cannot tell which database it is',
      };
    }
    if (!present(previewUrl)) {
      return { ok: false, reason: 'a preview deployment has no PREVIEW_DATABASE_URL' };
    }
    return { ok: true, url: (previewUrl as string).trim(), source: 'preview' };
  }

  if (present(productionUrl)) {
    return { ok: true, url: (productionUrl as string).trim(), source: 'production' };
  }
  return { ok: false, reason: 'no database URL configured' };
}
