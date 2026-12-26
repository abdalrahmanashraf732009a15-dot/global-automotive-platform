/**
 * Reconcile the raw vehicle dataset with the frozen and published catalogues.
 *
 * Inputs, read only:
 *   data/vehicles/<make>/<model>.json   the raw dataset on this branch
 *   apps/web/src/data/cars-pass.json    the frozen snapshot (canonical 12:45Z)
 *   data/published.json                 the published list, when a branch has one
 *
 * Outputs:
 *   docs/reports/data-gap-133-120.json  machine-readable archive of the same data
 *   docs/reports/data-gap-133-120.md    the report
 *
 * Nothing under data/ or apps/web/src/data/ is written. This script reports; it
 * never completes, edits or drops a model.
 *
 * Run: node scripts/reconcile-data.ts   (Node 22 runs TypeScript directly)
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const RAW_DIR = 'data/vehicles';
const FROZEN_PATH = 'apps/web/src/data/cars-pass.json';
const PUBLISHED_PATH = 'data/published.json';
const OUT_JSON = 'docs/reports/data-gap-133-120.json';
const OUT_MD = 'docs/reports/data-gap-133-120.md';
/** Where the frozen and published files are read from when this branch lacks them. */
const TARGET_REFS = ['origin/feat/vision-phase-a', 'feat/vision-phase-a'];

/**
 * Counts quoted from outside the files this script reads, so the report can name
 * them without pretending the script measured them. Each one carries its source.
 */
const DOCUMENTED_REFERENCE_NUMBERS: { value: number; label: string; source: string }[] = [
  {
    value: 110,
    label: 'صفًا دخلت قاعدة معزولة (PGlite) بعد الترحيلين 0007 و0008',
    source: 'docs/reports/VISION-REVIEW.md، القسم ب، على فرع feat/vision-phase-a',
  },
  {
    value: 36,
    label: 'صفحة موديل ثابتة في بناء gh-pages المنشور (ar/cars/*/index.html)',
    source: 'origin/gh-pages عند 95592a320acef11d2e78d052e38d0e5e705486dc',
  },
];

/** Body-style and trim words dropped for the loose name comparison only. */
const BODY_STYLE_WORDS = new Set([
  'sedan',
  'saloon',
  'coupe',
  'convertible',
  'cabriolet',
  'pickup',
  'wagon',
  'hatchback',
  'suv',
  'crossover',
]);

interface RawSource {
  url?: string;
  retrieved_at?: string;
  publisher?: string;
  publisher_type?: string;
}

interface RawModel {
  id?: string;
  make?: string;
  model?: string;
  market?: string;
  sources?: RawSource[];
  variants?: { name?: string }[];
}

interface CatalogueRow {
  id?: string;
  make?: string;
  model?: string;
  trim?: string | null;
  year?: number | null;
  market?: string;
  data_status?: string;
  catalogue_eligible?: boolean;
  complete?: boolean;
  sources?: Record<string, string>;
  notes?: string;
}

interface CatalogueFile {
  count?: number;
  complete_count?: number;
  catalogue_count?: number;
  draft_count?: number;
  generated_from?: string;
  cars?: CatalogueRow[];
}

interface MissingRawEntry {
  id: string;
  file: string;
  make: string;
  model: string;
  year: null;
  market: string | null;
  source: string | null;
  publisher: string | null;
  retrieved_at: string | null;
}

interface MissingPublishedEntry {
  ids: string[];
  make: string;
  model: string;
  years: string[];
  markets: string[];
  source: string | null;
}

interface Archive {
  generated_at: string;
  generated_by: string;
  branch: string;
  base_branch: string;
  target_branch: string;
  inputs: {
    raw: { path: string; files: number };
    frozen: {
      path: string;
      present: boolean;
      origin: string | null;
      sha256: string | null;
      declared_count: number | null;
      declared_eligible: number | null;
      generated_from: string | null;
    };
    published: {
      path: string;
      present: boolean;
      fallback_used: boolean;
      resolved_path: string;
      origin: string | null;
      sha256: string | null;
    };
  };
  counts: Record<
    | 'raw_files'
    | 'raw_models'
    | 'raw_makes'
    | 'raw_variants'
    | 'frozen_rows'
    | 'frozen_models'
    | 'frozen_makes'
    | 'frozen_eligible'
    | 'frozen_with_year'
    | 'published_rows'
    | 'published_models'
    | 'published_makes'
    | 'published_with_year'
    | 'models_in_both'
    | 'raw_files_missing_from_published'
    | 'raw_models_missing_from_published'
    | 'raw_files_missing_from_frozen'
    | 'published_models_missing_from_raw'
    | 'loose_name_matches_that_exact_matching_misses',
    number
  >;
  raw_missing_from_published: MissingRawEntry[];
  raw_missing_from_frozen: MissingRawEntry[];
  published_missing_from_raw: MissingPublishedEntry[];
  models_in_both: { make: string; model: string; raw_ids: string[]; published_ids: string[] }[];
  documented_reference_numbers: { value: number; label: string; source: string }[];
  notes: string[];
}

interface RawEntry {
  id: string;
  file: string;
  make: string;
  model: string;
  market: string | null;
  variants: number;
  source: string | null;
  publisher: string | null;
  retrieved_at: string | null;
}

interface PublishedEntry {
  id: string;
  make: string;
  model: string;
  year: number | null;
  market: string | null;
  trim: string | null;
  eligible: boolean;
  source: string | null;
}

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(join(ROOT, relativePath), 'utf8')) as T;
}

function normalizeName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Normalized name with body-style words removed, for the loose comparison. */
function looseName(value: string): string {
  return normalizeName(value)
    .split(' ')
    .filter((token) => token.length > 0 && !BODY_STYLE_WORDS.has(token))
    .join(' ');
}

function modelKey(make: string, model: string): string {
  return `${normalizeName(make)}\u0000${normalizeName(model)}`;
}

function looseKey(make: string, model: string): string {
  return `${normalizeName(make)}\u0000${looseName(model)}`;
}

function firstSourceUrl(row: CatalogueRow): string | null {
  const map = row.sources;
  if (!map || typeof map !== 'object') return null;
  for (const value of Object.values(map)) {
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return null;
}

function readRawEntries(): RawEntry[] {
  const root = join(ROOT, RAW_DIR);
  const entries: RawEntry[] = [];
  for (const makeDir of readdirSync(root, { withFileTypes: true })) {
    if (!makeDir.isDirectory()) continue;
    const dirPath = join(root, makeDir.name);
    for (const file of readdirSync(dirPath, { withFileTypes: true })) {
      if (!file.isFile() || !file.name.endsWith('.json')) continue;
      const relativePath = `${RAW_DIR}/${makeDir.name}/${file.name}`;
      const raw = readJson<RawModel>(relativePath);
      const primary = raw.sources?.[0];
      entries.push({
        id: raw.id ?? file.name.replace(/\.json$/, ''),
        file: relativePath,
        make: raw.make ?? makeDir.name,
        model: raw.model ?? '',
        market: raw.market ?? null,
        variants: Array.isArray(raw.variants) ? raw.variants.length : 0,
        source: primary?.url ?? null,
        publisher: primary?.publisher ?? null,
        retrieved_at: primary?.retrieved_at ?? null,
      });
    }
  }
  entries.sort((a, b) => a.file.localeCompare(b.file));
  return entries;
}

/**
 * Read a catalogue file from the working tree, or, when this branch does not
 * carry it, from a git ref. The frozen snapshot lives on the target branch
 * (feat/vision-phase-a); the data branch does not have it, and copying it here
 * would put a data file in a report-only change.
 */
function readCatalogueText(
  relativePath: string,
  refs: string[],
): { text: string; origin: string; sha256: string } | null {
  const absolutePath = join(ROOT, relativePath);
  if (existsSync(absolutePath)) {
    const buffer = readFileSync(absolutePath);
    return {
      text: buffer.toString('utf8'),
      origin: 'working tree',
      sha256: createHash('sha256').update(buffer).digest('hex'),
    };
  }
  for (const ref of refs) {
    try {
      const text = execFileSync('git', ['show', `${ref}:${relativePath}`], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      return {
        text,
        origin: `git:${ref}`,
        sha256: createHash('sha256').update(text).digest('hex'),
      };
    } catch {
      // The ref does not carry the file; try the next one.
    }
  }
  return null;
}

function readCatalogue(
  relativePath: string,
  refs: string[],
): {
  rows: PublishedEntry[];
  meta: {
    present: boolean;
    origin: string | null;
    sha256: string | null;
    count: number | null;
    eligible: number | null;
    generated_from: string | null;
  };
} {
  const source = readCatalogueText(relativePath, refs);
  if (source === null) {
    return {
      rows: [],
      meta: {
        present: false,
        origin: null,
        sha256: null,
        count: null,
        eligible: null,
        generated_from: null,
      },
    };
  }
  const parsed = JSON.parse(source.text) as CatalogueFile | CatalogueRow[];
  const rowsRaw = Array.isArray(parsed) ? parsed : (parsed.cars ?? []);
  const rows: PublishedEntry[] = rowsRaw.map((row, index) => ({
    id: row.id ?? `row-${index + 1}`,
    make: row.make ?? '',
    model: row.model ?? '',
    year: typeof row.year === 'number' ? row.year : null,
    market: row.market ?? null,
    trim: row.trim ?? null,
    eligible: row.catalogue_eligible !== false,
    source: firstSourceUrl(row),
  }));
  return {
    rows,
    meta: {
      present: true,
      origin: source.origin,
      sha256: source.sha256,
      count: Array.isArray(parsed) ? rows.length : (parsed.count ?? rows.length),
      eligible: Array.isArray(parsed)
        ? rows.filter((row) => row.eligible).length
        : (parsed.catalogue_count ?? null),
      generated_from: Array.isArray(parsed) ? null : (parsed.generated_from ?? null),
    },
  };
}

function distinct(values: (string | null)[]): string[] {
  return [
    ...new Set(
      values.filter((value): value is string => typeof value === 'string' && value.length > 0),
    ),
  ].sort();
}

function main(): void {
  const raw = readRawEntries();
  const frozen = readCatalogue(FROZEN_PATH, TARGET_REFS);
  const publishedFile = readCatalogue(PUBLISHED_PATH, TARGET_REFS);
  const publishedIsFallback = !publishedFile.meta.present;
  const published = publishedIsFallback ? frozen : publishedFile;

  const rawModels = new Map<string, RawEntry[]>();
  for (const entry of raw) {
    const key = modelKey(entry.make, entry.model);
    const list = rawModels.get(key) ?? [];
    list.push(entry);
    rawModels.set(key, list);
  }

  const publishedModels = new Map<string, PublishedEntry[]>();
  const publishedLoose = new Set<string>();
  for (const row of published.rows) {
    const key = modelKey(row.make, row.model);
    const list = publishedModels.get(key) ?? [];
    list.push(row);
    publishedModels.set(key, list);
    publishedLoose.add(looseKey(row.make, row.model));
  }

  const frozenModels = new Map<string, PublishedEntry[]>();
  for (const row of frozen.rows) {
    const key = modelKey(row.make, row.model);
    const list = frozenModels.get(key) ?? [];
    list.push(row);
    frozenModels.set(key, list);
  }

  const rawMissingFromPublished = raw.filter(
    (entry) => !publishedModels.has(modelKey(entry.make, entry.model)),
  );
  const rawMissingFromFrozen = raw.filter(
    (entry) => !frozenModels.has(modelKey(entry.make, entry.model)),
  );
  const publishedMissingFromRaw = [...publishedModels.entries()]
    .filter(([key]) => !rawModels.has(key))
    .map(([key, rows]) => ({ key, rows }))
    .sort((a, b) => a.key.localeCompare(b.key));

  const looseOnlyMatches = rawMissingFromPublished.filter((entry) =>
    publishedLoose.has(looseKey(entry.make, entry.model)),
  );

  const rawModelKeys = [...rawModels.keys()];
  const overlapKeys = rawModelKeys.filter((key) => publishedModels.has(key));

  const counts = {
    raw_files: raw.length,
    raw_models: rawModels.size,
    raw_makes: distinct(raw.map((entry) => entry.make)).length,
    raw_variants: raw.reduce((total, entry) => total + entry.variants, 0),
    frozen_rows: frozen.rows.length,
    frozen_models: frozenModels.size,
    frozen_makes: distinct(frozen.rows.map((row) => row.make)).length,
    frozen_eligible: frozen.meta.eligible ?? frozen.rows.filter((row) => row.eligible).length,
    frozen_with_year: frozen.rows.filter((row) => row.year !== null).length,
    published_rows: published.rows.length,
    published_models: publishedModels.size,
    published_makes: distinct(published.rows.map((row) => row.make)).length,
    published_with_year: published.rows.filter((row) => row.year !== null).length,
    models_in_both: overlapKeys.length,
    raw_files_missing_from_published: rawMissingFromPublished.length,
    raw_models_missing_from_published: rawModels.size - overlapKeys.length,
    raw_files_missing_from_frozen: rawMissingFromFrozen.length,
    published_models_missing_from_raw: publishedMissingFromRaw.length,
    loose_name_matches_that_exact_matching_misses: looseOnlyMatches.length,
  };

  const inputs = {
    raw: { path: `${RAW_DIR}/**/*.json`, files: raw.length },
    frozen: {
      path: FROZEN_PATH,
      present: frozen.meta.present,
      origin: frozen.meta.origin,
      sha256: frozen.meta.sha256,
      declared_count: frozen.meta.count,
      declared_eligible: frozen.meta.eligible,
      generated_from: frozen.meta.generated_from,
    },
    published: {
      path: PUBLISHED_PATH,
      present: publishedFile.meta.present,
      fallback_used: publishedIsFallback,
      resolved_path: publishedIsFallback ? FROZEN_PATH : PUBLISHED_PATH,
      origin: published.meta.origin,
      sha256: published.meta.sha256,
    },
  };

  const archive: Archive = {
    generated_at: new Date().toISOString(),
    generated_by: 'scripts/reconcile-data.ts',
    branch: 'chore/data-gap',
    base_branch: 'data/vision-catalog-63',
    target_branch: 'feat/vision-phase-a',
    inputs,
    counts,
    raw_missing_from_published: rawMissingFromPublished.map((entry) => ({
      id: entry.id,
      file: entry.file,
      make: entry.make,
      model: entry.model,
      year: null,
      market: entry.market,
      source: entry.source,
      publisher: entry.publisher,
      retrieved_at: entry.retrieved_at,
    })),
    raw_missing_from_frozen: rawMissingFromFrozen.map((entry) => ({
      id: entry.id,
      file: entry.file,
      make: entry.make,
      model: entry.model,
      year: null,
      market: entry.market,
      source: entry.source,
      publisher: entry.publisher,
      retrieved_at: entry.retrieved_at,
    })),
    published_missing_from_raw: publishedMissingFromRaw.map(({ rows }) => ({
      ids: rows.map((row) => row.id),
      make: rows[0]?.make ?? '',
      model: rows[0]?.model ?? '',
      years: distinct(rows.map((row) => (row.year === null ? null : String(row.year)))),
      markets: distinct(rows.map((row) => row.market)),
      source: rows.find((row) => row.source)?.source ?? null,
    })),
    models_in_both: overlapKeys
      .map((key) => {
        const rawEntries = rawModels.get(key) ?? [];
        const publishedRows = publishedModels.get(key) ?? [];
        return {
          make: rawEntries[0]?.make ?? publishedRows[0]?.make ?? '',
          model: rawEntries[0]?.model ?? publishedRows[0]?.model ?? '',
          raw_ids: rawEntries.map((entry) => entry.id),
          published_ids: publishedRows.map((row) => row.id),
        };
      })
      .sort((a, b) => `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`)),
    documented_reference_numbers: DOCUMENTED_REFERENCE_NUMBERS,
    notes: [
      'No data/published.json exists on this branch or on feat/vision-phase-a, so the published column is the frozen snapshot read as a fallback. The report says so wherever the published numbers appear.',
      'The frozen snapshot lives on feat/vision-phase-a and is read from there with git show; it is not copied onto this branch.',
      'A raw file carries no numeric model year: model_year is listed among the fields the source does not record, so every raw row reports year: null instead of an inferred year.',
      'Matching is on normalized make + model. Body-style words are dropped only in the loose comparison, which is reported as a sensitivity check, not used for the lists.',
    ],
  };

  mkdirSync(join(ROOT, 'docs/reports'), { recursive: true });
  writeFileSync(join(ROOT, OUT_JSON), `${JSON.stringify(archive, null, 2)}\n`, 'utf8');
  writeFileSync(join(ROOT, OUT_MD), renderMarkdown(archive), 'utf8');

  process.stdout.write(
    `raw ${counts.raw_files} files / ${counts.raw_models} models · frozen ${counts.frozen_rows} rows / ${counts.frozen_models} models · published ${counts.published_rows} rows / ${counts.published_models} models · raw missing from published ${counts.raw_files_missing_from_published} · published missing from raw ${counts.published_models_missing_from_raw}\n`,
  );
  process.stdout.write(`wrote ${OUT_MD} and ${OUT_JSON}\n`);
}

/** The report, built from the archive so the two files cannot disagree. */
function renderMarkdown(archive: Archive): string {
  const { counts, inputs } = archive;
  const lines: string[] = [];

  lines.push('# تقرير فرق البيانات: فرع البيانات (raw) مقابل الكتالوج المجمّد والمنشور');
  lines.push('');
  lines.push(
    `**الفرع:** \`chore/data-gap\` من \`origin/data/vision-catalog-63\` · **الهدف:** \`feat/vision-phase-a\` · **توليد:** ${archive.generated_at} · **السكربت:** \`scripts/reconcile-data.ts\``,
  );
  lines.push('');
  lines.push(
    'هذا التقرير للقراءة فقط. لم يُعدَّل أي ملف تحت `data/` ولا تحت `apps/web/src/data/`، ولم يُضف طراز ولا يُستبعد طراز في هذا الـPR.',
  );
  lines.push('');

  lines.push('## 1. الخلاصة');
  lines.push('');
  lines.push(
    `- **raw (فرع البيانات):** ${counts.raw_files} ملفًا، ${counts.raw_models} موديلًا مميزًا (ماركة + موديل)، ${counts.raw_makes} ماركات، ${counts.raw_variants} فئة.`,
  );
  lines.push(
    `- **frozen (اللقطة المجمّدة):** ${counts.frozen_rows} صفًا، ${counts.frozen_models} موديلًا مميزًا، ${counts.frozen_makes} ماركة، ${counts.frozen_eligible} صفًا مؤهلًا للكتالوج، ${counts.frozen_with_year} صفًا بسنة موديل.`,
  );
  lines.push(
    `- **published:** \`${inputs.published.resolved_path}\` كـfallback، ${counts.published_rows} صفًا و${counts.published_models} موديلًا. \`data/published.json\` غير موجود في الفرعين.`,
  );
  lines.push(`- **المشترك بين raw وpublished:** ${counts.models_in_both} موديلًا فقط.`);
  lines.push(
    `- **في raw وليس في published:** ${counts.raw_files_missing_from_published} ملفًا (${counts.raw_models_missing_from_published} موديلًا).`,
  );
  lines.push(`- **في raw وليس في frozen:** ${counts.raw_files_missing_from_frozen} ملفًا.`);
  lines.push(
    `- **في published وليس في raw:** ${counts.published_models_missing_from_raw} موديلًا (القسم 6، إضافة على المطلوب لأنها النصف الثاني من الفرق).`,
  );
  lines.push('');

  lines.push('## 2. المدخلات وطريقة القراءة');
  lines.push('');
  lines.push('| المدخل | المسار | موجود | مقروء من | sha256 | ملاحظة |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  lines.push(
    `| raw | \`${inputs.raw.path}\` | نعم (${inputs.raw.files} ملفًا) | working tree | — | ملف لكل موديل ولكل سوق؛ قد يوجد الموديل نفسه في سوقين. |`,
  );
  lines.push(
    `| frozen | \`${inputs.frozen.path}\` | ${inputs.frozen.present ? 'نعم' : 'لا'} | ${inputs.frozen.origin ?? '—'} | \`${inputs.frozen.sha256 ?? '—'}\` | declared count ${inputs.frozen.declared_count ?? '—'} · declared eligible ${inputs.frozen.declared_eligible ?? '—'} · generated_from ${inputs.frozen.generated_from ?? '—'} |`,
  );
  lines.push(
    `| published | \`${inputs.published.path}\` | ${inputs.published.present ? 'نعم' : 'لا'} | ${inputs.published.present ? (inputs.published.origin ?? '—') : '—'} | ${inputs.published.present ? `\`${inputs.published.sha256 ?? '—'}\`` : '—'} | ${
      inputs.published.fallback_used
        ? `غير موجود، فاستُخدم \`${inputs.published.resolved_path}\` كـfallback صريح.`
        : 'موجود واستُخدم كما هو.'
    } |`,
  );
  lines.push('');
  if (inputs.frozen.origin !== null && inputs.frozen.origin !== 'working tree') {
    lines.push(
      `اللقطة المجمّدة \`${inputs.frozen.path}\` غير موجودة في فرع البيانات، فقُرئت من \`${inputs.frozen.origin}\` (فرع الهدف) بلا نسخها إلى هذا الفرع: نسخها كان سيضع ملف بيانات داخل تغيير للتقارير فقط.`,
    );
    lines.push('');
  }
  lines.push(
    `المطابقة على (ماركة + موديل) بعد تطبيع الاسم (حروف صغيرة، بلا تشكيل ولا علامات). أسماء الفئات (sedan، coupe، pickup، SUV) لا تُحذف في القوائم. فحص حساسية: لو حُذفت من الطرفين لكان ${counts.loose_name_matches_that_exact_matching_misses} ملفًا إضافيًا متطابقًا بالاسم فقط، وتبقى ${counts.raw_files_missing_from_published - counts.loose_name_matches_that_exact_matching_misses} ملفًا بلا مقابل، فالفرق ليس فرق تسمية.`,
  );
  lines.push('');
  lines.push(
    'ملف raw لا يحمل سنة موديل رقمية: `model_year` مذكور في حقول «لم تُسجَّل»، ولذلك كل صف raw في هذا التقرير يقول `null` بدل سنة مخترعة.',
  );
  lines.push('');

  lines.push('## 3. جدول الأعداد الثلاثة');
  lines.push('');
  lines.push('| العدّ | raw (فرع البيانات) | frozen (اللقطة) | published |');
  lines.push('| --- | --- | --- | --- |');
  lines.push(
    `| ملفات / صفوف | ${counts.raw_files} ملفًا | ${counts.frozen_rows} صفًا | ${counts.published_rows} صفًا |`,
  );
  lines.push(
    `| موديلات مميزة | ${counts.raw_models} | ${counts.frozen_models} | ${counts.published_models} |`,
  );
  lines.push(
    `| ماركات | ${counts.raw_makes} | ${counts.frozen_makes} | ${counts.published_makes} |`,
  );
  lines.push(
    `| بسنة موديل | 0 (غير مسجّلة في raw) | ${counts.frozen_with_year} | ${counts.published_with_year} |`,
  );
  lines.push(`| مؤهل للكتالوج | — | ${counts.frozen_eligible} | ${counts.frozen_eligible} |`);
  lines.push('');

  lines.push('## 4. في raw وليس في published');
  lines.push('');
  lines.push(
    `${archive.raw_missing_from_published.length} ملفًا. السنة \`null\` لأن raw لا يسجّلها، والمصدر هو أول مصدر في ملف الموديل.`,
  );
  lines.push('');
  lines.push('| # | id | الماركة | الموديل | السنة | السوق | المصدر |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  archive.raw_missing_from_published.forEach((entry, index) => {
    lines.push(
      `| ${index + 1} | \`${entry.id}\` | ${entry.make} | ${entry.model} | — | ${entry.market ?? '—'} | ${entry.source ?? '—'} |`,
    );
  });
  lines.push('');

  lines.push('## 5. في raw وليس في frozen');
  lines.push('');
  if (inputs.published.fallback_used) {
    lines.push(
      'published مساوٍ لـfrozen في هذا الفرع (الـfallback)، فالقائمتان متطابقتان. الرقم هنا مذكور للتأكيد لا للتكرار.',
    );
  } else {
    lines.push('published يختلف عن frozen في هذا الفرع، فالقائمة أدناه مستقلة.');
  }
  lines.push('');
  lines.push(`العدد: ${archive.raw_missing_from_frozen.length} ملفًا.`);
  lines.push('');
  lines.push('| # | id | الماركة | الموديل | السنة | السوق | المصدر |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  archive.raw_missing_from_frozen.forEach((entry, index) => {
    lines.push(
      `| ${index + 1} | \`${entry.id}\` | ${entry.make} | ${entry.model} | — | ${entry.market ?? '—'} | ${entry.source ?? '—'} |`,
    );
  });
  lines.push('');

  lines.push('## 6. في published وليس في raw (إضافة)');
  lines.push('');
  lines.push(
    `هذه ${archive.published_missing_from_raw.length} موديلًا موجودة في الكتالوج ولا ملف لها في فرع البيانات. تُفسّر لماذا لا يكفي إضافة الـ13 (أو أي عدد) إلى raw لتطابق العددين: الفرق في الاتجاهين.`,
  );
  lines.push('');
  lines.push('| # | id | الماركة | الموديل | السنة | السوق | المصدر |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  archive.published_missing_from_raw.forEach((entry, index) => {
    lines.push(
      `| ${index + 1} | \`${entry.ids.join('`, `')}\` | ${entry.make} | ${entry.model} | ${entry.years.join(' / ') || '—'} | ${entry.markets.join(' / ') || '—'} | ${entry.source ?? '—'} |`,
    );
  });
  lines.push('');

  lines.push('## 7. الموديلات المشتركة');
  lines.push('');
  lines.push(`| # | الماركة | الموديل | id في raw | id في published |`);
  lines.push('| --- | --- | --- | --- | --- |');
  archive.models_in_both.forEach((entry, index) => {
    lines.push(
      `| ${index + 1} | ${entry.make} | ${entry.model} | \`${entry.raw_ids.join('`, `')}\` | \`${entry.published_ids.join('`, `')}\` |`,
    );
  });
  lines.push('');

  lines.push('## 8. التوصية');
  lines.push('');
  lines.push('لكل موديل في القائمتين أعلاه قرار واحد من اثنين، ولا ثالث:');
  lines.push('');
  lines.push(
    '1. **يُكمَّل بمصدر:** يُضاف للموديل ما ينقصه (سنة موديل من وثيقة مصنّع رسمية، أو الحقول الناقصة) مع رابط المصدر وتاريخ الجلب والاقتباس، كما في بقية ملفات raw. الموديل الذي لا سنة له في أي وثيقة رسمية يبقى بلا سنة ولا تُخترع له سنة.',
  );
  lines.push(
    '2. **يُستبعد بسبب مكتوب:** يُكتب في `data/DEFERRED-MODELS.md` سبب الاستبعاد (سوق غير مستهدف، مصدر غير رسمي، بيانات لا تُتحقق)، ويُذكر معرّف الموديل، فلا يبقى الفرق صامتًا.',
  );
  lines.push('');
  lines.push(
    'الترتيب المقترح للعمل: موديلات raw الناقصة أولًا (لأنها موثّقة بالفعل ولها مصدر في الملف)، ثم موديلات published التي لا ملف لها (تحتاج بناء ملف raw كامل، وهو عمل أكبر).',
  );
  lines.push('');
  lines.push('هذا الـPR لا ينفّذ أيًّا من القرارين: لا تعديل بيانات ولا حذف ولا إضافة.');
  lines.push('');

  lines.push('## 9. عن الرقمين 133 و120');
  lines.push('');
  lines.push(
    `الأمر بني على «${counts.raw_files} طرازًا في فرع البيانات و120 في الكتالوج المنشور»، والفرق بينهما 13. القياس يقول غير ذلك، وهذا ما قيس: 133 هو عدد **ملفات** raw بالضبط، لكنها ${counts.raw_models} موديلًا مميزًا (لأن موديلًا واحدًا قد يوجد في سوقين، مثل Camry وCorolla وXpander).`,
  );
  lines.push('');
  lines.push('**رقم 120 لا يطابق أي قياس في الفرعين.** هذه كل الأرقام المرشحة، وأين قيست:');
  lines.push('');
  lines.push('| الرقم | ما هو | مصدره |');
  lines.push('| --- | --- | --- |');
  lines.push(`| ${counts.raw_files} | ملفات raw | \`${RAW_DIR}/**/*.json\` على فرع البيانات |`);
  lines.push(
    `| ${counts.raw_models} | موديلات raw مميزة (ماركة + موديل) | نفس الملفات بعد التطبيع |`,
  );
  lines.push(`| ${counts.frozen_rows} | صفوف اللقطة المجمّدة | \`${FROZEN_PATH}\` على فرع الهدف |`);
  lines.push(`| ${counts.frozen_models} | موديلات مميزة في اللقطة | نفس الملف |`);
  lines.push(
    `| ${counts.frozen_eligible} | صفوف مؤهلة للكتالوج في اللقطة | \`catalogue_count\` داخل الملف |`,
  );
  lines.push(`| ${counts.frozen_with_year} | صفوف بسنة موديل في اللقطة | نفس الملف |`);
  archive.documented_reference_numbers.forEach((reference) => {
    lines.push(
      `| ${reference.value} | ${reference.label} | ${reference.source} (مرجع موثّق، لا يقرأه السكربت من الملفات) |`,
    );
  });
  lines.push('');
  lines.push(
    `والفرق الحقيقي ليس 13 في اتجاه واحد: ${counts.raw_files_missing_from_published} ملفًا (${counts.raw_models_missing_from_published} موديلًا) في raw وليست في published، و${counts.published_models_missing_from_raw} موديلًا في published وليس لها ملف في raw. الفرقان في اتجاهين متعاكسين، فلا يكفي إضافة 13 طرازًا لتطابق العددين.`,
  );
  lines.push('');
  lines.push(
    'ما يحتاجه القرار منك: أي رقم تقصده بـ120 (المؤهل 111، أم ما دخل القاعدة 110، أم الصفحات المنشورة 36)، حتى يكون الفرع التالي مبنياً على العدد الصحيح. لا يخترع هذا التقرير تفسيرًا لرقم لم يُقس.',
  );
  lines.push('');

  lines.push('## 10. إعادة التوليد');
  lines.push('');
  lines.push('```bash');
  lines.push('node scripts/reconcile-data.ts');
  lines.push(
    'npx prettier --write docs/reports/data-gap-133-120.md docs/reports/data-gap-133-120.json',
  );
  lines.push('```');
  lines.push('');
  lines.push(
    'السكربت يقرأ الملفات ويكتب هذا التقرير وملف JSON فقط. لا شبكة، ولا قاعدة بيانات، ولا اعتماد على حزمة خارجية. سطر prettier مطلوب لأن الفحص في CI يشمل `docs/`، والسكربت لا يشغّل prettier بنفسه.',
  );
  lines.push('');

  return `${lines.join('\n')}\n`;
}

main();
