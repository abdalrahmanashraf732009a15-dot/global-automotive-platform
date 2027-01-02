import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deleteOwnedPhoto } from './photo-delete';
import { LocalDiskDriver } from './storage';

/** حذف ملفات: only the uploader (or an admin/moderator) removes the file. */
describe('deleteOwnedPhoto', () => {
  let root: string;
  let store: LocalDiskDriver;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'vision-photo-delete-'));
    store = new LocalDiskDriver(root);
    await store.put('parts/user-1/abc-123.jpg', Buffer.from('jpeg-bytes'));
    await store.put('community/user-1/def-456.png', Buffer.from('png-bytes'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('owner deletes their part photo from disk and detaches references', async () => {
    const detach = jest.fn(async () => 2);
    const out = await deleteOwnedPhoto(
      store,
      'parts',
      'user-1',
      'abc-123.jpg',
      { sub: 'user-1' },
      detach,
    );
    expect(out).toEqual({ deleted: true, key: 'parts/user-1/abc-123.jpg', detached: 2 });
    expect(await store.exists('parts/user-1/abc-123.jpg')).toBe(false);
    expect(detach).toHaveBeenCalledWith(
      [
        '/part-offers/photos/parts/user-1/abc-123.jpg',
        '/api/part-offers/photos/parts/user-1/abc-123.jpg',
        '/api/v1/part-offers/photos/parts/user-1/abc-123.jpg',
      ],
      false,
    );
  });

  it('owner deletes their community photo', async () => {
    const out = await deleteOwnedPhoto(store, 'community', 'user-1', 'def-456.png', {
      sub: 'user-1',
      roles: ['user'],
    });
    expect(out.deleted).toBe(true);
    expect(await store.exists('community/user-1/def-456.png')).toBe(false);
  });

  it('a stranger is refused and the file stays', async () => {
    await expect(
      deleteOwnedPhoto(store, 'parts', 'user-1', 'abc-123.jpg', { sub: 'user-2', roles: ['user'] }),
    ).rejects.toThrow('Only the uploader');
    expect(await store.exists('parts/user-1/abc-123.jpg')).toBe(true);
  });

  it('an admin (or moderator) can delete another user’s photo', async () => {
    for (const role of ['admin', 'moderator']) {
      await store.put('parts/user-1/abc-123.jpg', Buffer.from('jpeg-bytes'));
      const out = await deleteOwnedPhoto(store, 'parts', 'user-1', 'abc-123.jpg', {
        sub: 'boss-1',
        roles: [role],
      });
      expect(out.deleted).toBe(true);
      expect(await store.exists('parts/user-1/abc-123.jpg')).toBe(false);
    }
  });

  it('missing file is an idempotent success and still detaches references', async () => {
    const detach = jest.fn(async () => 1);
    await expect(
      deleteOwnedPhoto(store, 'parts', 'user-1', 'nope-000.jpg', { sub: 'user-1' }, detach),
    ).resolves.toEqual({ deleted: true, key: 'parts/user-1/nope-000.jpg', detached: 1 });
    expect(detach).toHaveBeenCalledTimes(1);
  });

  it('deleting the same photo twice succeeds both times', async () => {
    await expect(
      deleteOwnedPhoto(store, 'community', 'user-1', 'def-456.png', { sub: 'user-1' }),
    ).resolves.toMatchObject({ deleted: true });
    await expect(
      deleteOwnedPhoto(store, 'community', 'user-1', 'def-456.png', { sub: 'user-1' }),
    ).resolves.toMatchObject({ deleted: true });
  });

  it('a stranger is refused even when the file is already gone', async () => {
    await expect(
      deleteOwnedPhoto(store, 'parts', 'user-1', 'nope-000.jpg', { sub: 'user-2' }),
    ).rejects.toThrow('Only the uploader');
  });

  it('traversal / non-image keys are refused before touching disk', async () => {
    for (const [owner, name] of [
      ['..', 'abc-123.jpg'],
      ['user-1', '..jpg'],
      ['user-1', 'evil.exe'],
      ['user/1', 'abc-123.jpg'],
    ]) {
      await expect(
        deleteOwnedPhoto(store, 'parts', owner, name, { sub: owner, roles: ['admin'] }),
      ).rejects.toThrow('Invalid photo key');
    }
    expect(await store.exists('parts/user-1/abc-123.jpg')).toBe(true);
  });
});
