#!/usr/bin/env node
/**
 * Upload the media files the API wrote to a Cloudflare R2 bucket, over the S3 API.
 *
 * The API still writes to local disk (apps/api/src/media/storage.ts, LocalDiskDriver),
 * so this script is the bridge: it walks a directory, keeps the storage keys exactly as
 * the API wrote them, and puts the same bytes in the bucket. It never re-encodes, never
 * renames and never deletes. Layout, limits and rules: infra/r2/README.md.
 *
 * Dry run is the default. `--apply` is the only way to write.
 *
 *   node --experimental-strip-types scripts/upload-to-r2.ts .media --offline
 *   node --experimental-strip-types scripts/upload-to-r2.ts .media
 *   node --experimental-strip-types scripts/upload-to-r2.ts .media --apply
 *
 * Names it reads: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET,
 * and optionally R2_PREFIX and R2_PUBLIC_BASE_URL. No secret is ever printed.
 */
import { createHash, createHmac } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join, relative, resolve, sep } from 'node:path';

const REGION = 'auto';
const SERVICE = 's3';
const ATTEMPTS = 3;
const EMPTY_SHA256 = createHash('sha256').update('').digest('hex');
/** One PUT per object; a bigger file would need multipart, which this script does not do. */
const MAX_SINGLE_PUT_BYTES = 100 * 1024 * 1024;
/** An extension not listed here is refused rather than guessed. */
const CONTENT_TYPES: Record<string, string> = {
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.pdf': 'application/pdf',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
};

const USAGE = `Upload the media the API wrote to a Cloudflare R2 bucket.

  node --experimental-strip-types scripts/upload-to-r2.ts [directory] [options]

  directory            where the API's media lives (default: .media, its MEDIA_DIR)
  --apply              upload. Without it the run only reports what it would do
  --offline            list what would be uploaded, with no network call and no credential
  --prefix <prefix>    prepend a prefix to every key (default: R2_PREFIX or empty)
  --self-test          print the signing of one fixed request and stop
  --help               this text

  Reads R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET.
  See infra/r2/README.md.`;

class UsageError extends Error {}

interface Options {
  directory: string;
  apply: boolean;
  offline: boolean;
  selfTest: boolean;
  help: boolean;
  prefix: string;
}

interface Credentials {
  accessKeyId: string;
  secretAccessKey: string;
}

interface Target {
  accountId: string;
  bucket: string;
}

interface Signed {
  headers: Record<string, string>;
  canonicalRequest: string;
  stringToSign: string;
  signature: string;
}

function sha256Hex(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

/** RFC 3986 escaping, which is stricter than encodeURIComponent about !'()*. */
function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (character) => '%' + character.charCodeAt(0).toString(16).toUpperCase(),
  );
}

function normaliseHeaderValue(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/**
 * AWS Signature Version 4 for one request, with the intermediates kept so --self-test
 * can print them. Signing headers are lowercased, trimmed and sorted, which is what the
 * specification asks for and what a server recomputes before it compares signatures.
 */
function signV4(input: {
  method: string;
  host: string;
  canonicalUri: string;
  headers: Record<string, string>;
  payloadSha256: string;
  credentials: Credentials;
  now: Date;
}): Signed {
  const stamp = input.now
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[-:]/g, '');
  const date = stamp.slice(0, 8);
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries({
    ...input.headers,
    'x-amz-content-sha256': input.payloadSha256,
    'x-amz-date': stamp,
  })) {
    headers[name.toLowerCase()] = normaliseHeaderValue(value);
  }
  const names = Object.keys(headers).sort();
  const canonicalHeaders = names.map((name) => `${name}:${headers[name]}\n`).join('');
  const signedHeaders = names.join(';');
  const canonicalRequest = [
    input.method,
    input.canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    input.payloadSha256,
  ].join('\n');
  const scope = `${date}/${REGION}/${SERVICE}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', stamp, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = hmac(
    hmac(hmac(hmac(`AWS4${input.credentials.secretAccessKey}`, date), REGION), SERVICE),
    'aws4_request',
  );
  const signature = createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');
  headers.authorization =
    `AWS4-HMAC-SHA256 Credential=${input.credentials.accessKeyId}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return { headers, canonicalRequest, stringToSign, signature };
}

function canonicalUriFor(bucket: string, key: string): string {
  return '/' + [bucket, ...key.split('/')].map(encodeRfc3986).join('/');
}

/** Cache policy by prefix: media keys never change, evidence is not public. */
function cacheControlFor(key: string): string {
  return key.startsWith('evidence/') ? 'private, no-store' : 'public, max-age=31536000, immutable';
}

function keyFor(root: string, file: string, prefix: string): string {
  const path = relative(root, file).split(sep).join('/');
  return prefix ? `${prefix.replace(/\/+$/, '')}/${path}` : path;
}

async function listFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  async function walk(directory: string): Promise<void> {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) files.push(path);
    }
  }
  await walk(root);
  return files.sort();
}

async function r2Request(
  target: Target,
  credentials: Credentials,
  method: string,
  key: string,
  body: Buffer | null,
  extraHeaders: Record<string, string> = {},
): Promise<Response> {
  const host = `${target.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = canonicalUriFor(target.bucket, key);
  const url = `https://${host}${canonicalUri}`;
  const payloadSha256 = body ? sha256Hex(body) : EMPTY_SHA256;
  const signed = signV4({
    method,
    host,
    canonicalUri,
    headers: { host, ...extraHeaders },
    payloadSha256,
    credentials,
    now: new Date(),
  });
  const headers: Record<string, string> = { authorization: signed.headers.authorization };
  for (const [name, value] of Object.entries(signed.headers)) {
    if (name !== 'host' && name !== 'authorization') headers[name] = value;
  }

  let lastError = '';
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, { method, headers, body: body ?? undefined });
      if (response.status === 403) {
        /* S3-compatible services echo the string they signed, which is the fastest way
           to find a signing bug. It is a 403 either way, so it does not retry. */
        const detail = await response.text();
        throw new Error(`${method} ${key}: 403 from R2\n${detail}`);
      }
      if (response.status < 500 && response.status !== 429) return response;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      if (error instanceof Error && error.message.includes('403 from R2')) throw error;
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (attempt < ATTEMPTS) {
      await new Promise((done) => setTimeout(done, 500 * attempt));
    }
  }
  throw new Error(`${method} ${key}: ${lastError || 'request failed'}`);
}

function required(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`${name} is not set. See infra/r2/README.md for the four names.`);
  }
  return value.trim();
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    directory: '.media',
    apply: false,
    offline: false,
    selfTest: false,
    help: false,
    prefix: process.env.R2_PREFIX ?? '',
  };
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--apply') options.apply = true;
    else if (argument === '--offline') options.offline = true;
    else if (argument === '--self-test') options.selfTest = true;
    else if (argument === '--help' || argument === '-h') options.help = true;
    else if (argument === '--prefix') {
      const value = argv[index + 1];
      if (!value) throw new UsageError('--prefix needs a value');
      options.prefix = value;
      index += 1;
    } else if (argument.startsWith('--')) throw new UsageError(`unknown option ${argument}`);
    else positional.push(argument);
  }
  if (positional.length > 1) throw new UsageError('one directory at a time');
  if (positional.length === 1) options.directory = positional[0];
  return options;
}

/** Prints the three intermediates for one fixed request, for a hand comparison. */
function selfTest(): void {
  const signed = signV4({
    method: 'GET',
    host: 'examplebucket.s3.amazonaws.com',
    canonicalUri: '/examplebucket/test.txt',
    headers: { host: 'examplebucket.s3.amazonaws.com', range: 'bytes=0-9' },
    payloadSha256: EMPTY_SHA256,
    credentials: {
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    },
    now: new Date('2013-05-24T00:00:00Z'),
  });
  console.log('canonical request:\n' + signed.canonicalRequest);
  console.log('\nstring to sign:\n' + signed.stringToSign);
  console.log('\nsignature: ' + signed.signature);
  console.log(
    '\nThis is a diagnostic, not a pass or fail: the expected signature for this example\n' +
      'is in the S3 Signature Version 4 documentation, and no live bucket was called.',
  );
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return 0;
  }
  if (options.selfTest) {
    selfTest();
    return 0;
  }

  const root = resolve(options.directory);
  const info = await stat(root).catch(() => null);
  if (!info || !info.isDirectory()) throw new Error(`${root} is not a directory`);
  const files = await listFiles(root);
  if (files.length === 0) {
    console.log(`nothing under ${root}`);
    return 0;
  }

  const target: Target | null = options.offline
    ? null
    : { accountId: required('R2_ACCOUNT_ID'), bucket: required('R2_BUCKET') };
  const credentials: Credentials | null = options.offline
    ? null
    : {
        accessKeyId: required('R2_ACCESS_KEY_ID'),
        secretAccessKey: required('R2_SECRET_ACCESS_KEY'),
      };

  console.log(
    `${options.apply ? 'uploading' : 'dry run'}: ${files.length} files under ${root}` +
      (target ? ` to bucket ${target.bucket}` : ' (offline, no bucket)'),
  );

  let uploaded = 0;
  let unchanged = 0;
  let refused = 0;
  let failed = 0;
  let bytes = 0;

  for (const file of files) {
    const key = keyFor(root, file, options.prefix);
    const extension = extname(file).toLowerCase();
    const contentType = CONTENT_TYPES[extension];
    if (!contentType) {
      refused += 1;
      console.error(`refused ${key}: no content type for "${extension || 'no extension'}"`);
      continue;
    }
    const body = await readFile(file);
    if (body.byteLength > MAX_SINGLE_PUT_BYTES) {
      refused += 1;
      console.error(`refused ${key}: ${body.byteLength} bytes is over the single-PUT limit`);
      continue;
    }
    const sha256 = sha256Hex(body);

    let state: 'upload' | 'unchanged' = 'upload';
    if (target && credentials) {
      const head = await r2Request(target, credentials, 'HEAD', key, null);
      if (head.status === 200) {
        state = head.headers.get('x-amz-meta-sha256') === sha256 ? 'unchanged' : 'upload';
      } else if (head.status !== 404) {
        failed += 1;
        console.error(`failed ${key}: HEAD answered ${head.status}`);
        continue;
      }
    }

    if (state === 'unchanged') {
      unchanged += 1;
      continue;
    }
    bytes += body.byteLength;
    if (!options.apply || !target || !credentials) {
      console.log(`would upload ${key} (${body.byteLength} bytes, ${contentType})`);
      continue;
    }

    const response = await r2Request(target, credentials, 'PUT', key, body, {
      'cache-control': cacheControlFor(key),
      'content-type': contentType,
      'x-amz-meta-sha256': sha256,
    });
    if (response.status >= 200 && response.status < 300) {
      uploaded += 1;
      console.log(`uploaded ${key} (${body.byteLength} bytes)`);
    } else {
      failed += 1;
      console.error(`failed ${key}: PUT answered ${response.status} ${await response.text()}`);
    }
  }

  console.log(
    `\n${uploaded} uploaded, ${unchanged} already there, ${refused} refused, ${failed} failed, ` +
      `${bytes} bytes ${options.apply ? 'sent' : 'to send'}`,
  );
  const publicBase = process.env.R2_PUBLIC_BASE_URL?.trim();
  if (publicBase && uploaded > 0) {
    console.log(`spot check a published object at ${publicBase.replace(/\/+$/, '')}/<key>`);
  }
  return failed === 0 && refused === 0 ? 0 : 1;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    if (error instanceof UsageError) {
      console.error(`${error.message}\n\n${USAGE}`);
      process.exitCode = 2;
      return;
    }
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
