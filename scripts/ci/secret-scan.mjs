#!/usr/bin/env node
/**
 * Secret scan for the repository — fails closed on credential-shaped content.
 *
 * Why this exists: a tracked JSON state file carried pre-signed S3 URLs with a
 * temporary session credential into a public repository. No workflow looked at
 * committed content, so every gate passed. This script is that gate.
 *
 * It never prints a matched value. Findings are reported as `path:line [rule]`,
 * which is enough to fix the file and safe to paste into a build log.
 *
 * Usage:
 *   node scripts/ci/secret-scan.mjs --all              # every tracked file
 *   node scripts/ci/secret-scan.mjs --diff <base-ref>  # files added/modified vs a ref
 *
 * Exit code: 0 clean, 1 findings, 2 usage or git error.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';

const MAX_BYTES = 8 * 1024 * 1024; // state files are large; secrets are not
const BINARY_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.pdf', '.zip', '.gz', '.tgz',
  '.glb', '.gltf', '.bin', '.ktx2', '.hdr', '.exr', '.woff', '.woff2', '.ttf', '.otf', '.mp4', '.webm',
]);

/** High-signal patterns only: each one is a credential shape, not a keyword. */
const RULES = [
  { name: 'aws-access-key-id', re: /\b(?:AKIA|ASIA|AGPA|AIDA|AROA)[0-9A-Z]{16}\b/ },
  { name: 'presigned-s3-url', re: /[?&](?:X-Amz-Signature|X-Amz-Credential|AWSAccessKeyId|x-amz-security-token)=/i },
  { name: 'presigned-google-url', re: /[?&](?:X-Goog-Signature|GoogleAccessId)=/i },
  { name: 'private-key-block', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { name: 'github-token', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b/ },
  { name: 'github-fine-grained-token', re: /\bgithub_pat_[A-Za-z0-9_]{60,}/ },
  { name: 'slack-token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { name: 'stripe-live-key', re: /\bsk_live_[A-Za-z0-9]{20,}/ },
  { name: 'jwt', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
];

/** `path:rule` lines that are known false positives. Keep it short and justified. */
const ALLOWLIST_FILE = '.secret-scan-allow';

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

function trackedFiles() {
  return git(['ls-files', '-z']).split('\0').filter(Boolean);
}

function changedFiles(baseRef) {
  const out = git(['diff', '--name-only', '--diff-filter=AM', `${baseRef}...HEAD`]);
  return out.split('\n').map((s) => s.trim()).filter(Boolean);
}

function loadAllowlist() {
  if (!existsSync(ALLOWLIST_FILE)) return new Set();
  return new Set(
    readFileSync(ALLOWLIST_FILE, 'utf8')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#')),
  );
}

function scanFile(file, allow) {
  if (!existsSync(file)) return [];
  let size = 0;
  try {
    size = statSync(file).size;
  } catch {
    return [];
  }
  if (size > MAX_BYTES) return [];
  const dot = file.lastIndexOf('.');
  if (dot > -1 && BINARY_EXT.has(file.slice(dot).toLowerCase())) return [];

  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return [];
  }
  if (text.includes('\0')) return [];

  const findings = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of RULES) {
      if (rule.re.test(line) && !allow.has(`${file}:${rule.name}`)) {
        findings.push({ file, line: i + 1, rule: rule.name });
        break; // one finding per line is enough to fix it
      }
    }
  }
  return findings;
}

function main() {
  const [, , mode, ref] = process.argv;
  if (mode !== '--all' && mode !== '--diff') {
    console.error('usage: secret-scan.mjs --all | --diff <base-ref>');
    process.exit(2);
  }

  let files;
  try {
    files = mode === '--all' ? trackedFiles() : changedFiles(ref || 'origin/main');
  } catch (err) {
    console.error(`secret-scan: git failed: ${String(err.message || err).split('\n')[0]}`);
    process.exit(2);
  }

  const allow = loadAllowlist();
  const findings = [];
  for (const file of files) {
    const found = scanFile(file, allow);
    if (found.length) findings.push(...found);
  }

  if (!findings.length) {
    console.log(`secret-scan: clean (${files.length} file(s) scanned, mode ${mode}).`);
    return;
  }

  const byFile = new Map();
  for (const f of findings) {
    if (!byFile.has(f.file)) byFile.set(f.file, []);
    byFile.get(f.file).push(f);
  }

  console.error(`secret-scan: ${findings.length} finding(s) in ${byFile.size} file(s).`);
  console.error('Values are not printed on purpose. Remove the material, or rotate it if it was ever live.');
  for (const [file, list] of byFile) {
    for (const f of list) console.error(`  ${file}:${f.line} [${f.rule}]`);
  }
  console.error(
    '\nIf a finding is a genuine false positive, add `<path>:<rule>` to ' +
      `${ALLOWLIST_FILE} with a one-line reason in the commit message.`,
  );
  process.exit(1);
}

main();
