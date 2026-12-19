/**
 * The asset-sourcing state file is a record of decisions, not a store of links.
 *
 * A model provider's download-info endpoint answers with a pre-signed URL: the object
 * lives in the provider's bucket, and the URL carries an access-key id, a signature and
 * a temporary session token. That URL is a credential with a short life. Writing it into
 * a tracked JSON file puts the credential in git, where it outlives the session by months.
 *
 * The rule, therefore: the state keeps the provider's asset id — the model uid — and the
 * measurements taken from the file. It never keeps the URL. Anyone who needs the bytes
 * again asks the provider for a fresh download URL at that moment and discards it.
 *
 * The uid is already the key of every `sizes` entry, so dropping the `url` field loses
 * nothing: `cars.<carId>.sizes.<uid>` stays, and it is the id you need.
 *
 * This module is the documented path. Use it from the sourcing scripts instead of calling
 * `fs.writeFileSync` on the state directly.
 */

import fs from 'node:fs';
import path from 'node:path';

/**
 * Query parameters that only appear on a signed URL. Deliberately narrow: a generic
 * `?sig=` or `?token=` would flag ordinary pages and teach people to ignore the check.
 */
const SIGNED_URL_PARAM =
  /[?&](?:X-Amz-Signature|X-Amz-Credential|AWSAccessKeyId|x-amz-security-token|X-Goog-Signature|GoogleAccessId)=/i;

/** Walks any JSON value and returns the paths of strings that look like signed URLs. */
export function findSignedUrls(value, at = '$', out = []) {
  if (typeof value === 'string') {
    if (SIGNED_URL_PARAM.test(value)) out.push(at);
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => findSignedUrls(v, `${at}[${i}]`, out));
    return out;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) findSignedUrls(v, `${at}.${k}`, out);
  }
  return out;
}

/** Throws before a write, naming paths only — never the value. */
export function assertNoSignedUrls(value, label = 'state') {
  const hits = findSignedUrls(value);
  if (hits.length) {
    throw new Error(
      `${label}: refusing to write ${hits.length} signed URL(s) ` +
        `(first at ${hits[0]}). Keep the provider's asset id, not the link.`,
    );
  }
}

/** The part of a URL that is safe to keep: scheme, host and path. No query, no fragment. */
export function stripQuery(url) {
  if (typeof url !== 'string') return url;
  return url.split('#')[0].split('?')[0];
}

/**
 * Records one measured asset under its provider uid.
 * Only numbers are accepted as measurements; a URL is rejected outright.
 */
export function recordSize(state, carId, uid, measurements) {
  if (typeof uid !== 'string' || !uid || /[:/]/.test(uid)) {
    throw new Error(`recordSize: uid must be a provider asset id, got ${typeof uid}`);
  }
  for (const [k, v] of Object.entries(measurements || {})) {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new Error(`recordSize: ${k} must be a finite number (uid ${uid})`);
    }
  }
  state.cars ??= {};
  state.cars[carId] ??= {};
  state.cars[carId].sizes ??= {};
  state.cars[carId].sizes[uid] = { ...measurements };
  return state.cars[carId].sizes[uid];
}

/** Validates, then writes atomically. The only sanctioned way to persist the state. */
export function saveState(file, state) {
  assertNoSignedUrls(state, path.basename(file));
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(state, null, 1)}\n`);
  fs.renameSync(tmp, file);
}
