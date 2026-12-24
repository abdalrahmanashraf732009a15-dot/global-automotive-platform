#!/usr/bin/env node
/**
 * Generates one VAPID key pair and prints it as .env lines (WP28).
 *
 * Run it once, per deployment, and put the three lines in the environment the API
 * runs in. The pair must not be committed: this repository is public, and a
 * private key in it would let anyone who can read the repository send a push to
 * every subscription the platform holds, signed as the platform.
 *
 *   node apps/api/scripts/generate-vapid-keys.mjs >> .env      (local development)
 *   node apps/api/scripts/generate-vapid-keys.mjs               (copy into the host's env)
 *
 * VAPID_SUBJECT is a contact the push services can use, not a credential: a
 * `mailto:` address or an `https:` URL. It defaults to a placeholder that must be
 * replaced with the real one before anything is sent to a real device.
 *
 * Changing the pair invalidates every existing subscription: the browsers
 * subscribed with the old public key, and a push signed with a new one is refused.
 */
import webPush from 'web-push';

const subject = process.argv[2] ?? 'mailto:replace-with-a-real-contact@example.com';
if (!/^(mailto:[^@\s]+@[^@\s]+|https:\/\/[^\s]+)$/.test(subject)) {
  console.error(`VAPID_SUBJECT must be a mailto: address or an https: URL (got "${subject}")`);
  process.exit(1);
}

const { publicKey, privateKey } = webPush.generateVAPIDKeys();
console.log(`# Generated ${new Date().toISOString()} - keep this out of git.`);
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
console.log(`VAPID_SUBJECT=${subject}`);
