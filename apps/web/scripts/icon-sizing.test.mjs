/**
 * Every inline icon in the app carries a class and its own width and height.
 *
 * This is the guard for the bug that put four page-wide icons on the home page:
 * an SVG with a viewBox and no size attribute paints at the width of its
 * container, and a bare `<svg {...BASE} />` in a component with no rule of its
 * own does exactly that. The stylesheet cannot catch it, because the size has to
 * be right in the component that draws the mark, so the check runs here and
 * fails the suite when a new SVG arrives without one.
 *
 * The rule: the opening <svg> tag names a class, and sets width and height as
 * attributes or as props (width={24} counts: it lands in the DOM as an
 * attribute). A mark that needs to scale with its container still declares the
 * size it is drawn at, and the stylesheet's max-width: 100% keeps it inside.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const srcRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

function tsxFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...tsxFiles(full));
    else if (entry.endsWith('.tsx')) out.push(full);
  }
  return out;
}

/**
 * The opening tag of every SVG element in a file, as written. Comments are
 * stripped first: prose that mentions the element is not an element.
 */
function svgTags(source) {
  source = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const tags = [];
  const re = /<svg\b/g;
  let match;
  while ((match = re.exec(source)) !== null) {
    const start = match.index;
    let depth = 0;
    let end = start;
    for (let i = start; i < source.length; i += 1) {
      if (source[i] === '{') depth += 1;
      else if (source[i] === '}') depth -= 1;
      else if (source[i] === '>' && depth === 0) {
        end = i + 1;
        break;
      }
    }
    tags.push({ start, tag: source.slice(start, end) });
  }
  return tags;
}

const files = tsxFiles(srcRoot);
const problems = [];

for (const file of files) {
  const source = readFileSync(file, 'utf8');
  for (const { tag } of svgTags(source)) {
    const where = `${path.relative(srcRoot, file)}: ${tag.split('\n')[0].trim()}`;
    if (!/\bclassName[=:]/.test(tag)) problems.push(`${where} — no className`);
    if (!/\bwidth[=:]/.test(tag)) problems.push(`${where} — no width`);
    if (!/\bheight[=:]/.test(tag)) problems.push(`${where} — no height`);
  }
}

test('every inline SVG has a class and an explicit size', () => {
  assert.ok(files.length > 0, 'no .tsx files found to check');
  assert.deepEqual(problems, [], `SVGs without a class or a size:\n${problems.join('\n')}`);
});

test('the icon sizing rule is in the stylesheet', () => {
  const css = readFileSync(path.join(srcRoot, 'app', 'globals.css'), 'utf8');
  const rule = /\.icon\s*\{[^}]*width:\s*24px[^}]*height:\s*24px[^}]*\}/s;
  assert.match(css, rule, '.icon must set an explicit width and height');
  assert.match(css, /\.icon\s*\{[^}]*max-width:\s*100%/s, '.icon must cap itself at its container');
});
