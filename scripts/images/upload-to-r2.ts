/**
 * Where a stored image goes.
 *
 * Cloudflare R2 when its four environment variables are present, a local directory otherwise.
 * `resolveStorage` reports which one is live, so a report never claims R2 when nothing was
 * uploaded. The R2 path signs the PUT itself with SigV4 (node:crypto, no SDK, no new dependency)
 * because the project does not take a dependency it cannot justify.
 */

import { createHash, createHmac } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  region: string;
  publicBaseUrl?: string;
}

export interface StorageTarget {
  kind: 'r2' | 'local';
  description: string;
  localDirectory?: string;
}

const DEFAULT_LOCAL_DIRECTORY = 'var/images';

/** Read the R2 credentials, or null when any of the four is missing. */
export function r2ConfigFromEnv(env: NodeJS.ProcessEnv = process.env): R2Config | null {
  const accountId = env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = env.R2_BUCKET?.trim();
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    return null;
  }
  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    region: env.R2_REGION?.trim() || 'auto',
    publicBaseUrl: env.R2_PUBLIC_BASE_URL?.trim() || undefined,
  };
}

/** R2 when it is configured, the local directory when it is not. */
export function resolveStorage(env: NodeJS.ProcessEnv = process.env): StorageTarget {
  const config = r2ConfigFromEnv(env);
  if (config) {
    return { kind: 'r2', description: `Cloudflare R2 bucket "${config.bucket}"` };
  }
  const localDirectory = env.IMAGE_STORAGE_DIR?.trim() || DEFAULT_LOCAL_DIRECTORY;
  return {
    kind: 'local',
    description: `local directory "${localDirectory}" (R2 credentials absent)`,
    localDirectory,
  };
}

export interface UploadInput {
  key: string;
  bytes: Buffer;
  contentType: string;
}

export interface UploadResult {
  key: string;
  url: string;
  etag: string | null;
  byteLength: number;
}

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

/** PUT one object with a SigV4 signature. Throws when the credentials are missing. */
export async function uploadToR2(
  input: UploadInput,
  config: R2Config | null = r2ConfigFromEnv(),
): Promise<UploadResult> {
  if (!config) {
    throw new Error(
      'R2 credentials are not configured: set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET, or use storeLocally',
    );
  }

  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${config.bucket}/${input.key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')}`;
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(input.bytes);
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');
  const scope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = hmacSha256(
    hmacSha256(
      hmacSha256(hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp), config.region),
      's3',
    ),
    'aws4_request',
  );
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  const response = await fetch(`https://${host}${canonicalUri}`, {
    method: 'PUT',
    headers: {
      authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      'content-type': input.contentType,
    },
    body: new Uint8Array(input.bytes),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    throw new Error(`R2 rejected the upload of ${input.key}: HTTP ${response.status}`);
  }

  return {
    key: input.key,
    url: config.publicBaseUrl
      ? `${config.publicBaseUrl.replace(/\/$/, '')}/${input.key}`
      : `https://${host}/${config.bucket}/${input.key}`,
    etag: response.headers.get('etag'),
    byteLength: input.bytes.length,
  };
}

/** Write the object under the local storage directory. Used when R2 is not configured. */
export async function storeLocally(
  input: UploadInput,
  directory: string = process.env.IMAGE_STORAGE_DIR?.trim() || DEFAULT_LOCAL_DIRECTORY,
): Promise<{ key: string; path: string; byteLength: number }> {
  const path = join(directory, input.key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, input.bytes);
  return { key: input.key, path, byteLength: input.bytes.length };
}
