import { createHash } from 'node:crypto';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';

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

/** Stores files under a local directory (MEDIA_DIR, default ./.media, git-ignored). */
export class LocalDiskDriver implements StorageDriver {
  constructor(private readonly root: string) {}

  private resolve(key: string): string {
    const p = normalize(join(this.root, key));
    if (!p.startsWith(normalize(this.root))) throw new Error('storage key escapes the media dir');
    return p;
  }

  async put(key: string, data: Buffer): Promise<void> {
    const p = this.resolve(key);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, data);
  }

  async get(key: string): Promise<Buffer> {
    return readFile(this.resolve(key));
  }

  async delete(key: string): Promise<void> {
    await rm(this.resolve(key), { force: true });
  }

  async exists(key: string): Promise<boolean> {
    try {
      await access(this.resolve(key));
      return true;
    } catch {
      return false;
    }
  }
}

export function sha256Hex(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}
