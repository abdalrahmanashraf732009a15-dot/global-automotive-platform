import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

/**
 * File storage abstraction (J4). One implementation exists: LocalDiskDriver.
 * It is temporary branch-review storage, not durable production storage:
 * community photo upload is hard-closed in production until a free durable
 * driver is proven with supervision, deletion and backup (reviewer storage
 * decision). An S3-compatible driver can be added later behind this
 * interface; no R2/S3 code or credentials are added now, and local disk is
 * never adopted as the durable answer by default.
 */
export interface StorageDriver {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  /** Optional: only drivers with remote objects can hand out signed URLs. */
  signedUrl?(key: string, expiresInSeconds: number): Promise<string>;
}

function isWithin(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
}

/** Stores files under a local directory (MEDIA_DIR, default ./.media, git-ignored). */
export class LocalDiskDriver implements StorageDriver {
  private readonly rootPath: string;

  constructor(root: string) {
    this.rootPath = resolve(root);
  }

  private resolveKey(key: string): string {
    if (!key || isAbsolute(key)) throw new Error('storage key escapes the media dir');
    const target = resolve(this.rootPath, key);
    if (!isWithin(this.rootPath, target) || target === this.rootPath)
      throw new Error('storage key escapes the media dir');
    return target;
  }

  /**
   * Resolve the nearest existing ancestor and refuse symlinks that leave the
   * storage root. A lexical prefix check alone accepts a sibling such as
   * `<root>-evil`, and it cannot see a symlink planted inside the root.
   */
  private async checkedPath(key: string, createParent = false): Promise<string> {
    const target = this.resolveKey(key);
    if (createParent) await mkdir(dirname(target), { recursive: true, mode: 0o700 });
    await mkdir(this.rootPath, { recursive: true, mode: 0o700 });
    const rootReal = await realpath(this.rootPath);
    let ancestor = dirname(target);
    for (;;) {
      try {
        const ancestorReal = await realpath(ancestor);
        if (!isWithin(rootReal, ancestorReal)) throw new Error('storage key escapes the media dir');
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        const parent = dirname(ancestor);
        if (parent === ancestor) throw error;
        ancestor = parent;
      }
    }
    try {
      const stat = await lstat(target);
      if (stat.isSymbolicLink()) {
        const targetReal = await realpath(target);
        if (!isWithin(rootReal, targetReal)) throw new Error('storage key escapes the media dir');
        throw new Error('storage key is a symbolic link');
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    return target;
  }

  async put(key: string, data: Buffer): Promise<void> {
    const target = await this.checkedPath(key, true);
    const temporary = join(dirname(target), `.vision-${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, data, { mode: 0o600, flag: 'wx' });
      await rename(temporary, target);
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async get(key: string): Promise<Buffer> {
    return readFile(await this.checkedPath(key));
  }

  async delete(key: string): Promise<void> {
    await rm(await this.checkedPath(key), { force: true });
  }

  async exists(key: string): Promise<boolean> {
    try {
      await lstat(await this.checkedPath(key));
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
  }
}

export function sha256Hex(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}
