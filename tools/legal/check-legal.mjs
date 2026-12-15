#!/usr/bin/env node
/**
 * The legal-drafts gate (WP18).
 *
 * `docs/legal/` holds four documents in two languages. Each one is a draft, and a draft that loses
 * its banner is a document that can be mistaken for published policy. This gate refuses that, and
 * refuses a document that exists in one language only, a banner with no date, and an index that
 * does not link a file on disk.
 *
 * No dependencies: Node's standard library only, so the `quality` job can run it without adding a
 * package. `--self-test` runs the gate's own negative cases against a throwaway tree, the same way
 * `tools/dataset/quality_selftest.py` does for the data gate.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

export const DOCUMENTS = ['terms-of-service', 'privacy-policy', 'cookie-policy', 'data-deletion'];
export const LANGUAGES = ['en', 'ar'];

/** The words a banner has to carry, in the language of the file it opens. */
const BANNER_WORDS = {
  en: { draft: /DRAFT/, advice: /NOT LEGAL ADVICE/i, lawyer: /lawyer/i },
  ar: { draft: /مسودة/, advice: /ليست استشارة قانونية/, lawyer: /محام/ },
};
const DATE = /\b20\d{2}-\d{2}-\d{2}\b/;

/** The blockquote at the top of the file, up to the first line that is not part of it. */
function bannerOf(text) {
  const lines = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === '') {
      if (lines.length > 0) break;
      continue;
    }
    if (!trimmed.startsWith('>')) break;
    lines.push(line);
  }
  return lines.join('\n');
}

/**
 * Every problem in `docs/legal/` under `root`, as human-readable strings. Empty means the folder
 * passes. Exported so the self-test can call it against a fixture tree.
 */
export function checkLegal(root) {
  const problems = [];
  const dir = join(root, 'docs', 'legal');
  if (!existsSync(dir)) return ['docs/legal does not exist'];

  for (const doc of DOCUMENTS) {
    for (const lang of LANGUAGES) {
      const name = `${doc}.${lang}.md`;
      const path = join(dir, name);
      if (!existsSync(path)) {
        problems.push(`${name}: missing (every document needs an en and an ar file)`);
        continue;
      }
      const text = readFileSync(path, 'utf8');
      const banner = bannerOf(text);
      if (banner === '') {
        problems.push(`${name}: no draft banner (the file must open with a ">" blockquote)`);
      } else {
        const words = BANNER_WORDS[lang];
        if (!words.draft.test(banner))
          problems.push(`${name}: the banner does not say it is a draft`);
        if (!words.advice.test(banner)) {
          problems.push(`${name}: the banner does not say it is not legal advice`);
        }
        if (!words.lawyer.test(banner)) {
          problems.push(`${name}: the banner does not say a lawyer has to review it`);
        }
        if (!DATE.test(banner)) problems.push(`${name}: the banner carries no date (yyyy-mm-dd)`);
      }
      const other = LANGUAGES.find((l) => l !== lang);
      if (!text.includes(`${doc}.${other}.md`)) {
        problems.push(`${name}: does not link the ${other} version (${doc}.${other}.md)`);
      }
      if (!/^# \S/m.test(text)) problems.push(`${name}: no level-1 heading`);
    }
  }

  const index = join(dir, 'README.md');
  if (!existsSync(index)) {
    problems.push('README.md: missing (the index of the folder)');
  } else {
    const readme = readFileSync(index, 'utf8');
    if (!/DRAFT/.test(readme))
      problems.push('README.md: does not state that the documents are drafts');
    for (const doc of DOCUMENTS) {
      for (const lang of LANGUAGES) {
        const name = `${doc}.${lang}.md`;
        if (!readme.includes(name)) problems.push(`README.md: does not link ${name}`);
      }
    }
  }
  return problems;
}

/* --------------------------------------------------------------------------------------------
 * Self-test: a good fixture passes, and each single break fails with the expected message.
 * ------------------------------------------------------------------------------------------ */

const GOOD_BANNER = {
  en: '> **DRAFT — NOT LEGAL ADVICE.** Drafted 2026-12-14. A lawyer has to review this.',
  ar: '> **مسودة — ليست استشارة قانونية.** صيغت في 2026-12-14. يجب أن يراجعها محامٍ.',
};

function writeFixture(root, overrides = {}) {
  const dir = join(root, 'docs', 'legal');
  mkdirSync(dir, { recursive: true });
  for (const doc of DOCUMENTS) {
    for (const lang of LANGUAGES) {
      const name = `${doc}.${lang}.md`;
      const other = LANGUAGES.find((l) => l !== lang);
      if (overrides[name] === null) continue; // a fixture may remove a file
      const body =
        overrides[name] ??
        `${GOOD_BANNER[lang]}\n\n# ${doc} (${lang})\n\nSee [${doc}.${other}.md](${doc}.${other}.md).\n`;
      writeFileSync(join(dir, name), body);
    }
  }
  const index =
    overrides['README.md'] ??
    `# Legal\n\nAll documents are DRAFT.\n\n${DOCUMENTS.flatMap((d) =>
      LANGUAGES.map((l) => `- [${d}.${l}.md](${d}.${l}.md)`),
    ).join('\n')}\n`;
  writeFileSync(join(dir, 'README.md'), index);
}

function selfTest() {
  const cases = [];
  const run = (label, mutate, expect) => {
    const root = mkdtempSync(join(tmpdir(), 'legal-gate-'));
    try {
      writeFixture(root, mutate());
      const problems = checkLegal(root);
      const ok = expect(problems);
      cases.push({ label, ok, problems });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };

  run(
    'a complete folder passes',
    () => ({}),
    (p) => p.length === 0,
  );
  run(
    'a banner that lost "not legal advice" fails',
    () => ({ 'privacy-policy.en.md': '> **DRAFT.** 2026-12-14, a lawyer will look.\n\n# P\n' }),
    (p) => p.some((m) => m.includes('not legal advice')),
  );
  run(
    'an Arabic banner that lost the lawyer sentence fails',
    () => ({ 'cookie-policy.ar.md': '> **مسودة — ليست استشارة قانونية.** 2026-12-14.\n\n# س\n' }),
    (p) => p.some((m) => m.includes('lawyer')),
  );
  run(
    'a banner with no date fails',
    () => ({
      'terms-of-service.en.md': '> **DRAFT — NOT LEGAL ADVICE.** Reviewed by a lawyer.\n\n# T\n',
    }),
    (p) => p.some((m) => m.includes('no date')),
  );
  run(
    'a file with no banner fails',
    () => ({ 'data-deletion.en.md': '# Data deletion\n\nDRAFT, not legal advice, a lawyer.\n' }),
    (p) => p.some((m) => m.includes('no draft banner')),
  );
  run(
    'a document with only the English file fails',
    () => ({ 'data-deletion.ar.md': null }),
    (p) => p.some((m) => m.includes('data-deletion.ar.md: missing')),
  );
  run(
    'a file that does not link its pair fails',
    () => ({ 'privacy-policy.ar.md': `${GOOD_BANNER.ar}\n\n# خصوصية\n` }),
    (p) => p.some((m) => m.includes('does not link the en version')),
  );
  run(
    'an index that skips a file fails',
    () => ({
      'README.md':
        '# Legal\n\nAll documents are DRAFT.\n\n- [terms-of-service.en.md](terms-of-service.en.md)\n',
    }),
    (p) => p.some((m) => m.includes('does not link')),
  );

  let failed = 0;
  for (const c of cases) {
    console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.label}`);
    if (!c.ok) {
      failed += 1;
      for (const m of c.problems) console.log(`       ${m}`);
    }
  }
  console.log(`\nself-test: ${cases.length - failed}/${cases.length} cases behaved as expected`);
  return failed === 0;
}

const invokedDirectly = process.argv[1] && process.argv[1] === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  if (process.argv.includes('--self-test')) {
    process.exit(selfTest() ? 0 : 1);
  }
  const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const problems = checkLegal(repo);
  if (problems.length > 0) {
    console.error(`legal drafts: ${problems.length} problem(s)`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    `legal drafts: ${DOCUMENTS.length} documents x ${LANGUAGES.length} languages, all banners present, index links all files`,
  );
}
