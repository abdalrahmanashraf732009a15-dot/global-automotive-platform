/**
 * Which connection string the display-state reader uses.
 *
 * A preview deployment reads its own database. The production name and the preview name are
 * never both usable in one process: if the production name is present in a preview, the
 * reader cannot tell which database it is talking to, so it reads neither and the page draws
 * placeholders. The same is true the other way round: a process that carries only a preview
 * name outside preview mode shows nothing rather than guessing.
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
  const previewMode =
    (env.GAP_PHASE ?? '').trim() === 'preview' && (env.VERCEL_ENV ?? '').trim() === 'preview';
  const productionUrl = env.DATABASE_URL;
  const previewUrl = env.PREVIEW_DATABASE_URL;

  if (previewMode) {
    if (present(productionUrl)) {
      return {
        ok: false,
        reason:
          'preview mode with DATABASE_URL set, so the reader cannot tell which database it is',
      };
    }
    if (!present(previewUrl)) {
      return { ok: false, reason: 'preview mode without PREVIEW_DATABASE_URL' };
    }
    return { ok: true, url: (previewUrl as string).trim(), source: 'preview' };
  }

  if (present(productionUrl)) {
    if (present(previewUrl)) {
      return {
        ok: false,
        reason:
          'PREVIEW_DATABASE_URL is set outside preview mode, so the reader cannot tell which database it is',
      };
    }
    return { ok: true, url: (productionUrl as string).trim(), source: 'production' };
  }

  if (present(previewUrl)) {
    return {
      ok: false,
      reason: 'PREVIEW_DATABASE_URL set outside preview mode, with no DATABASE_URL',
    };
  }
  return { ok: false, reason: 'no database URL configured' };
}
