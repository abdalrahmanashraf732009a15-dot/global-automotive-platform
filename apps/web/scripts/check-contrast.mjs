#!/usr/bin/env node
/**
 * Contrast gate for the VISION design system.
 *
 * The identity's colours are declared once, in packages/ui/src/tokens.css, and
 * every text/surface pairing the site uses is listed below with its threshold:
 * 4.5:1 for normal text, 3:1 for large text and for the boundary of an
 * interactive control (WCAG 2.1 AA, 1.4.3 and 1.4.11).
 *
 * The ratios are recomputed from the hex values on every run, so a token cannot
 * be nudged "a little" for a screenshot without this failing. The old pairs that
 * failed the audit are kept at the bottom as a record of what was replaced.
 *
 * Run: node apps/web/scripts/check-contrast.mjs  (or pnpm check:contrast)
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const tokensPath = resolve(here, '../../../packages/ui/src/tokens.css');
const css = readFileSync(tokensPath, 'utf8');

const tokens = new Map();
for (const m of css.matchAll(/--gap-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
  tokens.set(m[1], m[2].toLowerCase());
}

const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function luminance(hex) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** [foreground token, background token, threshold, what it is used for] */
const PAIRS = [
  ['fg', 'bg', 4.5, 'body text on the page'],
  ['fg', 'surface', 4.5, 'body text on a card'],
  ['fg-dim', 'bg', 4.5, 'secondary text on the page'],
  ['fg-dim', 'surface', 4.5, 'secondary text on a card'],
  ['accent-ink', 'accent', 4.5, 'primary button label'],
  ['accent-ink', 'accent-hover', 4.5, 'primary button label, hover'],
  ['accent-ink', 'accent-active', 4.5, 'primary button label, pressed'],
  ['accent-text', 'bg', 4.5, 'blue text and links on the page'],
  ['accent-text', 'surface', 4.5, 'blue text and links on a card'],
  ['accent-text', 'accent-soft', 4.5, 'blue text on a tinted surface'],
  ['navy-800', 'surface', 4.5, 'headings on a card'],
  ['navy-800', 'bg', 4.5, 'headings on the page'],
  ['fg-inverse', 'surface-inverse', 4.5, 'studio stage text'],
  ['fg-inverse-dim', 'surface-inverse', 4.5, 'studio stage secondary text'],
  ['inverse-accent', 'surface-inverse', 4.5, 'studio stage accent text'],
  ['fg-inverse', 'navy-800', 4.5, 'navy footer headings and brand'],
  ['fg-inverse-dim', 'navy-800', 4.5, 'navy footer links and notes'],
  ['fg-inverse', 'navy-700', 4.5, 'statistics band and CTA headings'],
  ['fg-inverse-dim', 'navy-700', 4.5, 'statistics band and CTA secondary text'],
  ['success', 'bg', 4.5, 'success text'],
  ['success', 'success-soft', 4.5, 'success text on its tint'],
  ['warning', 'bg', 4.5, 'warning text'],
  ['warning', 'warning-soft', 4.5, 'warning text on its tint'],
  ['error', 'bg', 4.5, 'error text'],
  ['error-ink', 'error-soft', 4.5, 'error text on its tint'],
  ['line-strong', 'bg', 3, 'control border on the page'],
  ['line-strong', 'surface', 3, 'control border on a card'],
  ['focus', 'bg', 3, 'focus ring'],
  ['focus', 'surface', 3, 'focus ring on a card'],
];

let failed = 0;
const rows = [];
for (const [fgName, bgName, min, use] of PAIRS) {
  const fg = tokens.get(fgName);
  const bg = tokens.get(bgName);
  if (!fg || !bg) {
    console.error(`missing token: --gap-${!fg ? fgName : bgName}`);
    failed += 1;
    continue;
  }
  const r = ratio(fg, bg);
  const ok = r >= min;
  if (!ok) failed += 1;
  rows.push(
    `${ok ? 'ok  ' : 'FAIL'}  ${r.toFixed(2).padStart(5)}:1  min ${min}  --gap-${fgName} ${fg} on --gap-${bgName} ${bg}  (${use})`,
  );
}

console.log(`tokens: ${tokensPath}`);
for (const row of rows) console.log(row);

/* The values the audit found failing, kept as a record of the replacement. */
const AUDIT = [
  ['#8c9299', '#ffffff', 'secondary text from the reference design'],
  ['#1d6bfb', '#f0f3f8', 'brand blue used as text on the page'],
];
console.log('\nreplaced (measured, for the record):');
for (const [fg, bg, what] of AUDIT) {
  console.log(`      ${ratio(fg, bg).toFixed(2).padStart(5)}:1  ${fg} on ${bg}  (${what})`);
}

if (failed > 0) {
  console.error(`\ncontrast gate: ${failed} pairing(s) below threshold`);
  process.exit(1);
}
console.log(`\ncontrast gate: ${PAIRS.length} pairings pass`);
