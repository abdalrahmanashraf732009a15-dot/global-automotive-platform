import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { StorageDriver } from './storage';

/**
 * Deleting an uploaded photo (حذف ملفات): the part-photo and community-photo
 * uploads both store under `<kind>/<ownerUserId>/<name>` on local disk, so
 * the key itself carries the owner. Only that owner — or an admin/moderator
 * cleaning up — may delete the file; anyone else is refused before the disk
 * is touched. References (offer photo rows, a post's image_url) are detached
 * first, so a failed disk delete leaves at worst an orphan file that a retry
 * can still remove, never a published page pointing at a missing photo.
 */
export type PhotoKind = 'parts' | 'community';

export interface PhotoActor {
  sub: string;
  roles?: string[];
}

export function isPhotoAdmin(actor: PhotoActor): boolean {
  return (actor.roles ?? []).some((r) => r === 'admin' || r === 'moderator');
}

const OWNER_RE = /^[\w-]+$/;
const NAME_RE = /^[\w-]+\.(jpg|png|webp)$/;

export async function deleteOwnedPhoto(
  store: StorageDriver,
  kind: PhotoKind,
  owner: string,
  name: string,
  actor: PhotoActor,
  detach?: (urls: string[], isAdmin: boolean) => Promise<number>,
): Promise<{ deleted: true; key: string; detached: number }> {
  if (!OWNER_RE.test(owner) || !NAME_RE.test(name) || name.includes('..')) {
    throw new BadRequestException({ code: 'BAD_KEY', message: 'Invalid photo key' });
  }
  const admin = isPhotoAdmin(actor);
  if (!admin && actor.sub !== owner) {
    throw new ForbiddenException({
      code: 'NOT_PHOTO_OWNER',
      message: 'Only the uploader (or an admin) can delete this photo',
    });
  }
  const key = `${kind}/${owner}/${name}`;
  /* Idempotent: a file that is already gone is the desired end state,
     not a 404 — a lost response can simply be retried. References are
     still detached on the retry, so a page never keeps pointing at a
     photo whose file a previous attempt already removed. Ownership
     above is checked exactly as before, missing file or not. */
  // The URL upload returned (what rows store) and the web-proxy spelling of
  // the same file, so either reference is detached.
  const base = kind === 'parts' ? `/part-offers/photos/${key}` : `/community/photos/${key}`;
  const urls = [base, `/api${base}`, `/api/v1${base}`];
  const detached = detach ? await detach(urls, admin) : 0;
  if (await store.exists(key)) await store.delete(key);
  return { deleted: true, key, detached };
}
