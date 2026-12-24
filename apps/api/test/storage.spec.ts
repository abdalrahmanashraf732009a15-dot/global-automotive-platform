import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalDiskDriver, sha256Hex } from '../src/media/storage';

/** The one storage driver in the tree: it writes under its root and nowhere else. */
describe('LocalDiskDriver', () => {
  let root: string;
  let driver: LocalDiskDriver;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'gap-storage-'));
    driver = new LocalDiskDriver(root);
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('round-trips bytes and creates the nested directories a key names', async () => {
    const data = Buffer.from('not a real image, just bytes');
    await driver.put('media/aa/bb/original.webp', data);
    expect(await driver.get('media/aa/bb/original.webp')).toEqual(data);
  });

  it('delete removes the file and is safe to repeat', async () => {
    await driver.put('media/x.webp', Buffer.from('x'));
    await driver.delete('media/x.webp');
    await expect(driver.get('media/x.webp')).rejects.toThrow();
    await expect(driver.delete('media/x.webp')).resolves.toBeUndefined();
  });

  it('refuses a key that would escape the media directory', async () => {
    await expect(driver.put('../outside.webp', Buffer.from('x'))).rejects.toThrow(
      /escapes the media dir/,
    );
    await expect(driver.get('../../etc/passwd')).rejects.toThrow(/escapes the media dir/);
  });

  it('sha256Hex is the plain lowercase hex digest', () => {
    expect(sha256Hex(Buffer.from('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
