'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { apiWithAuth } from '@/lib/server-auth';

/**
 * The console's writes, as server actions.
 *
 * Every one of them posts a plain HTML form: the console ships no client
 * JavaScript at all (order 045), so a reviewer's browser sends a form, the server
 * calls the API with the session cookie, and the answer is a redirect back to the
 * same tab carrying either `ok` or the API's own error code in the query string.
 * The API's gate is unchanged - these actions add no authority of their own: the
 * access token is the reviewer's, and the database still refuses a row that does
 * not pass fn_approve_verified, the display guard or the licence guard.
 *
 * The form's own fields are read strictly, never fail-open: an action that is
 * not exactly `approve` or `reject` is refused instead of becoming an approval,
 * a confidence outside 90-100 is refused instead of clamped into a figure the
 * reviewer never stated, and a status field carrying a value the console does
 * not offer is refused instead of being read as its opposite. The redirect
 * back carries the tab's filters and page with it (from the form's own
 * `return_search`, else the referer), rebuilt from an allowlist so neither
 * source can smuggle a different destination into the URL.
 */

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
}

const REVIEW_TABLES = new Set([
  'asset_licenses',
  'engine_configurations',
  'vehicle_configurations',
  'dimensions',
  'vehicle_specifications',
  'vehicle_slot_options',
  'compatibility_records',
  'media_assets',
  'vehicle_images',
  'vehicle_3d_models',
  'assets_3d',
]);
const MODEL_STATUSES = new Set(['draft', 'in_review', 'published', 'archived']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function localeOf(form: FormData): string {
  return text(form, 'locale') === 'en' ? 'en' : 'ar';
}
function tableOf(form: FormData): string | null {
  const table = text(form, 'table');
  return REVIEW_TABLES.has(table) ? table : null;
}
function idOf(form: FormData): string | null {
  const id = text(form, 'id');
  return UUID.test(id) ? id : null;
}

/**
 * Every sensitive write here (review approve/reject, bulk approve,
 * manufacturer on/off, image display, 3D publish/archive) is a two-step
 * form in sections.tsx: the first click only opens the confirmation
 * disclosure, and the submit inside it carries a required `confirmed`
 * checkbox the reviewer must tick. The server re-checks that exact value
 * and refuses anything else — a bare or accidental post (Enter in a reason
 * field, a replayed form without the tick) executes nothing. Fail closed:
 * only the literal `1` confirms.
 */
function confirmed(form: FormData): boolean {
  return text(form, 'confirmed') === '1';
}

/** The filter/page keys a tab may return to; outcome keys never travel back. */
const RETURN_KEYS = ['table', 'status', 'q', 'page', 'view', 'reviewer', 'display'] as const;
const RETURN_TOKEN = /^[a-z0-9_-]{1,64}$/i;

function sanitizeReturn(params: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams();
  for (const key of RETURN_KEYS) {
    const value = params.get(key);
    if (!value) continue;
    if (key === 'page') {
      const page = Number(value);
      if (Number.isInteger(page) && page >= 1 && page <= 100_000) out.set(key, String(page));
    } else if (key === 'q' || key === 'reviewer') {
      out.set(key, value.slice(0, 200));
    } else if (RETURN_TOKEN.test(value)) {
      out.set(key, value);
    }
  }
  return out;
}

/**
 * Where the reviewer was: the filters and page the form was rendered under,
 * carried in `return_search`, or the referer's own query when the form did
 * not carry it. Both are untrusted input, so only allowlisted keys with
 * allowlisted shapes survive, and the referer must name this console.
 */
async function returnParams(form: FormData, locale: string): Promise<URLSearchParams> {
  const fromForm = text(form, 'return_search').slice(0, 2000);
  if (fromForm) {
    const params = sanitizeReturn(new URLSearchParams(fromForm.replace(/^\?/, '')));
    if ([...params.keys()].length > 0) return params;
  }
  try {
    const referer = (await headers()).get('referer');
    if (referer) {
      const url = new URL(referer);
      if (url.pathname === `/${locale}/admin`) return sanitizeReturn(url.searchParams);
    }
  } catch {
    /* no request scope or an unparsable referer: the bare tab is the fallback */
  }
  return new URLSearchParams();
}

/** Where the reviewer goes back to: the tab they acted on, with an outcome. */
function back(
  locale: string,
  tab: string,
  outcome: { ok?: string; error?: string; extra?: Record<string, string> },
  ret: URLSearchParams,
): string {
  const q = new URLSearchParams({ tab });
  for (const [key, value] of ret) q.set(key, value);
  if (outcome.ok) q.set('ok', outcome.ok);
  if (outcome.error) q.set('error', outcome.error);
  for (const [key, value] of Object.entries(outcome.extra ?? {})) q.set(key, value);
  return `/${locale}/admin?${q.toString()}`;
}

async function call(path: string, method: string, body?: unknown): Promise<string | null> {
  const res = await apiWithAuth(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (res.ok) return null;
  const parsed = (await res.json().catch(() => null)) as { code?: string } | null;
  return parsed?.code ?? 'SAVE_FAILED';
}

export async function reviewAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const ret = await returnParams(form, locale);
  const table = tableOf(form);
  const id = idOf(form);
  if (!table || !id) redirect(back(locale, 'review', { error: 'INVALID_TARGET' }, ret));
  if (!confirmed(form)) redirect(back(locale, 'review', { error: 'VALIDATION_FAILED' }, ret));
  const action = text(form, 'action');
  if (action !== 'approve' && action !== 'reject')
    redirect(back(locale, 'review', { error: 'VALIDATION_FAILED' }, ret));
  const reason = text(form, 'reason').trim();
  /* The field is only drawn for verification rows; absent keeps the form's own
     default of 100, present must be the integer the reviewer typed, 90-100. */
  const confidenceText = text(form, 'confidence').trim();
  const confidence = confidenceText === '' ? 100 : Number(confidenceText);
  if (!Number.isInteger(confidence) || confidence < 90 || confidence > 100)
    redirect(back(locale, 'review', { error: 'VALIDATION_FAILED' }, ret));
  const error = await call(`/admin/review/${table}/${id}/${action}`, 'POST', {
    reason,
    ...(action === 'approve' ? { confidence } : {}),
  });
  redirect(back(locale, 'review', error ? { error } : { ok: action }, ret));
}

export async function bulkApproveAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const ret = await returnParams(form, locale);
  const table = tableOf(form);
  if (!table || table === 'compatibility_records')
    redirect(back(locale, 'bulk', { error: 'INVALID_TARGET' }, ret));
  if (!confirmed(form)) redirect(back(locale, 'bulk', { error: 'VALIDATION_FAILED' }, ret));
  const reason = text(form, 'reason').trim();
  /* Every pasted token is accounted for: a token that is not a UUID and a
     repeat of one already listed are counted as skipped, never silently
     dropped, so the result the reviewer reads covers the whole paste. */
  const tokens = text(form, 'ids')
    .split(/[\s,]+/)
    .map((value) => value.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const ids: string[] = [];
  let duplicates = 0;
  for (const token of tokens) {
    if (!UUID.test(token)) continue;
    const key = token.toLowerCase();
    if (seen.has(key)) duplicates += 1;
    else {
      seen.add(key);
      ids.push(token);
    }
  }
  const skipped = tokens.length - ids.length;
  const counts = { skipped: String(skipped), duplicates: String(duplicates) };
  if (ids.length === 0) redirect(back(locale, 'bulk', { error: 'NO_IDS', extra: counts }, ret));

  const res = await apiWithAuth(`/admin/review/${table}/bulk-approve`, {
    method: 'POST',
    body: JSON.stringify({ ids, reason }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { code?: string } | null;
    redirect(back(locale, 'bulk', { error: body?.code ?? 'SAVE_FAILED', extra: counts }, ret));
  }
  // The batch answers per row, so the counts travel back in the URL: a reviewer
  // who approved nine of ten sees which nine landed and which code refused the
  // tenth, without the console holding any state of its own. The answer is
  // read defensively: a malformed body is a failed save, not a crash, and the
  // counts are bounded by the batch that was actually sent.
  const body = (await res.json().catch(() => null)) as {
    approved?: unknown;
    requested?: unknown;
    failed?: { code?: unknown }[];
  } | null;
  if (!body || !Array.isArray(body.failed))
    redirect(back(locale, 'bulk', { error: 'SAVE_FAILED', extra: counts }, ret));
  const bounded = (value: unknown): number => {
    const n = Number(value);
    return Number.isInteger(n) && n >= 0 ? Math.min(n, ids.length) : 0;
  };
  const codes = [
    ...new Set(
      body.failed
        .map((row) => (typeof row?.code === 'string' ? row.code : ''))
        .filter((code) => /^[A-Z0-9_]{1,64}$/.test(code)),
    ),
  ]
    .slice(0, 5)
    .join(',');
  redirect(
    back(
      locale,
      'bulk',
      {
        ok: 'bulk',
        extra: {
          approved: String(bounded(body.approved)),
          requested: String(bounded(body.requested) || ids.length),
          failed: String(Math.min(body.failed.length, ids.length)),
          ...counts,
          ...(codes ? { codes } : {}),
        },
      },
      ret,
    ),
  );
}

export async function companyStatusAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const ret = await returnParams(form, locale);
  const id = idOf(form);
  if (!id) redirect(back(locale, 'manufacturers', { error: 'INVALID_TARGET' }, ret));
  if (!confirmed(form))
    redirect(back(locale, 'manufacturers', { error: 'VALIDATION_FAILED' }, ret));
  const isActive = text(form, 'is_active');
  if (isActive !== 'true' && isActive !== 'false')
    redirect(back(locale, 'manufacturers', { error: 'VALIDATION_FAILED' }, ret));
  const error = await call(`/admin/manufacturers/${id}`, 'PATCH', {
    is_active: isActive === 'true',
  });
  redirect(back(locale, 'manufacturers', error ? { error } : { ok: 'manufacturers' }, ret));
}

export async function imageDisplayAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const ret = await returnParams(form, locale);
  const id = idOf(form);
  if (!id) redirect(back(locale, 'images', { error: 'INVALID_TARGET' }, ret));
  if (!confirmed(form)) redirect(back(locale, 'images', { error: 'VALIDATION_FAILED' }, ret));
  const displayStatus = text(form, 'display_status');
  if (displayStatus !== 'displayed' && displayStatus !== 'not_displayed')
    redirect(back(locale, 'images', { error: 'VALIDATION_FAILED' }, ret));
  const reason = text(form, 'reason').trim();
  const error = await call(`/admin/images/${id}/display`, 'PATCH', {
    display_status: displayStatus,
    ...(displayStatus === 'displayed' ? { reason } : {}),
  });
  redirect(back(locale, 'images', error ? { error } : { ok: 'images' }, ret));
}

export async function modelStatusAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const ret = await returnParams(form, locale);
  const id = idOf(form);
  if (!id) redirect(back(locale, '3d', { error: 'INVALID_TARGET' }, ret));
  if (!confirmed(form)) redirect(back(locale, '3d', { error: 'VALIDATION_FAILED' }, ret));
  const status = text(form, 'status');
  if (!MODEL_STATUSES.has(status))
    redirect(back(locale, '3d', { error: 'VALIDATION_FAILED' }, ret));
  const error = await call(`/admin/3d/${id}`, 'PATCH', { status });
  redirect(back(locale, '3d', error ? { error } : { ok: '3d' }, ret));
}
