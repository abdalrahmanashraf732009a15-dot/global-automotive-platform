import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { LocalDiskDriver } from './storage';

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
  store: LocalDiskDriver,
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
  if (!(await store.exists(key))) {
    throw new NotFoundException({ code: 'PHOTO_NOT_FOUND', message: 'Photo not found' });
  }
  // The URL upload returned (what rows store) and the web-proxy spelling of
  // the same file, so either reference is detached.
  const urls =
    kind === 'parts'
      ? [`/part-offers/photos/${key}`, `/api/part-offers/photos/${key}`]
      : [`/community/photos/${key}`, `/api/community/photos/${key}`];
  const detached = detach ? await detach(urls, admin) : 0;
  await store.delete(key);
  return { deleted: true, key, detached };
}
