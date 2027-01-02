import { mkdtemp, readFile, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalDiskDriver } from './storage';

describe('LocalDiskDriver containment', () => {
  it('writes atomically inside the root and reads back', async () => {
    const root = await mkdtemp(join(tmpdir(), 'vision-media-'));
    const driver = new LocalDiskDriver(join(root, 'media'));
    await driver.put('community/u1/a.jpg', Buffer.from('photo'));
    await expect(driver.get('community/u1/a.jpg')).resolves.toEqual(Buffer.from('photo'));
    await expect(driver.exists('community/u1/a.jpg')).resolves.toBe(true);
    await expect(driver.exists('community/u1/missing.jpg')).resolves.toBe(false);
  });

  it('refuses a sibling-prefix escape', async () => {
    const root = await mkdtemp(join(tmpdir(), 'vision-media-'));
    const driver = new LocalDiskDriver(join(root, 'media'));
    await expect(driver.put('../media-evil/x.jpg', Buffer.from('x'))).rejects.toThrow(
      'escapes the media dir',
    );
  });

  it('refuses symlinks that leave the root', async () => {
    const root = await mkdtemp(join(tmpdir(), 'vision-media-'));
    const outside = join(root, 'outside.txt');
    await writeFile(outside, 'outside');
    const driver = new LocalDiskDriver(join(root, 'media'));
    await driver.put('seed.txt', Buffer.from('seed'));
    await symlink(outside, join(root, 'media', 'linked.txt'));
    await expect(driver.get('linked.txt')).rejects.toThrow('escapes the media dir');
    await expect(readFile(outside, 'utf8')).resolves.toBe('outside');
  });
});
