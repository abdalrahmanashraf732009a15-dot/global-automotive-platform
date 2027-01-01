'use server';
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

/** Where the reviewer goes back to: the tab they acted on, with an outcome. */
function back(locale: string, tab: string, outcome: { ok?: string; error?: string }): string {
  const q = new URLSearchParams({ tab });
  if (outcome.ok) q.set('ok', outcome.ok);
  if (outcome.error) q.set('error', outcome.error);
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
  const table = tableOf(form);
  const id = idOf(form);
  if (!table || !id) redirect(back(locale, 'review', { error: 'INVALID_TARGET' }));
  const action = text(form, 'action') === 'reject' ? 'reject' : 'approve';
  const reason = text(form, 'reason').trim();
  const confidence = Number(text(form, 'confidence')) || 100;
  const error = await call(`/admin/review/${table}/${id}/${action}`, 'POST', {
    reason,
    ...(action === 'approve' ? { confidence } : {}),
  });
  redirect(back(locale, 'review', error ? { error } : { ok: action }));
}

export async function bulkApproveAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const table = tableOf(form);
  if (!table || table === 'compatibility_records')
    redirect(back(locale, 'bulk', { error: 'INVALID_TARGET' }));
  const reason = text(form, 'reason').trim();
  const ids = text(form, 'ids')
    .split(/[\s,]+/)
    .map((value) => value.trim())
    .filter((value) => UUID.test(value));
  if (ids.length === 0) redirect(back(locale, 'bulk', { error: 'NO_IDS' }));

  const res = await apiWithAuth(`/admin/review/${table}/bulk-approve`, {
    method: 'POST',
    body: JSON.stringify({ ids, reason }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { code?: string } | null;
    redirect(back(locale, 'bulk', { error: body?.code ?? 'SAVE_FAILED' }));
  }
  // The batch answers per row, so the counts travel back in the URL: a reviewer
  // who approved nine of ten sees which nine landed and which code refused the
  // tenth, without the console holding any state of its own.
  const body = (await res.json()) as {
    approved: number;
    requested: number;
    failed: { code: string }[];
  };
  const codes = [...new Set(body.failed.map((row) => row.code))].slice(0, 5).join(',');
  const q = new URLSearchParams({
    tab: 'bulk',
    ok: 'bulk',
    approved: String(body.approved),
    requested: String(body.requested),
    failed: String(body.failed.length),
    ...(codes ? { codes } : {}),
  });
  redirect(`/${locale}/admin?${q.toString()}`);
}

export async function companyStatusAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const id = idOf(form);
  if (!id) redirect(back(locale, 'manufacturers', { error: 'INVALID_TARGET' }));
  const active = text(form, 'is_active') === 'true';
  const error = await call(`/admin/manufacturers/${id}`, 'PATCH', { is_active: active });
  redirect(back(locale, 'manufacturers', error ? { error } : { ok: 'manufacturers' }));
}

export async function imageDisplayAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const id = idOf(form);
  if (!id) redirect(back(locale, 'images', { error: 'INVALID_TARGET' }));
  const displayStatus =
    text(form, 'display_status') === 'displayed' ? 'displayed' : 'not_displayed';
  const reason = text(form, 'reason').trim();
  const error = await call(`/admin/images/${id}/display`, 'PATCH', {
    display_status: displayStatus,
    ...(displayStatus === 'displayed' ? { reason } : {}),
  });
  redirect(back(locale, 'images', error ? { error } : { ok: 'images' }));
}

export async function modelStatusAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const id = idOf(form);
  if (!id) redirect(back(locale, '3d', { error: 'INVALID_TARGET' }));
  const status = text(form, 'status');
  const error = await call(`/admin/3d/${id}`, 'PATCH', { status });
  redirect(back(locale, '3d', error ? { error } : { ok: '3d' }));
}
