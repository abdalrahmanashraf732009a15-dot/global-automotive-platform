/**
 * WP22 - the translation pipeline: one sentence in, one cached Arabic sentence out.
 *
 * Three providers, in the order they are tried for a sentence nobody has translated:
 *
 *   agent-generated  the translation memory (memory/en-ar.json): an AI agent wrote this
 *                    Arabic once, and every configuration carrying the same sentence
 *                    reuses it. This is the path the owner's order runs on, because no
 *                    paid translation service is in use. It is not 'manual': no person
 *                    has written or signed off a sentence in that file, and the cache
 *                    says so in the provider column.
 *   glossary         composed from glossary.json: mechanical, useful for a sentence the
 *                    memory has not seen, and it reports every token it could not
 *                    translate instead of inventing one.
 *   google-translate Google Cloud Translation v2. Needs GOOGLE_TRANSLATE_API_KEY and
 *                    TRANSLATION_ALLOW_PAID=true. Both are absent on purpose: the order
 *                    forbids paid services, so this provider exists, is documented, and
 *                    refuses to run unless someone turns it on deliberately.
 *
 * The cache is `translation_cache` (migration 0016). Two lookups before any provider
 * runs: the unit itself (entity, field, locale), then the sentence (source_hash, locale)
 * across units. The second is what stops forty configurations producing forty slightly
 * different Arabic sentences for "Petrol".
 *
 * Run it:
 *   pnpm translate --text "8-Speed Automatic Transmission"
 *   pnpm translate --check
 *   pnpm translate --stats
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Glossary, normaliseSource } from './glossary.js';
import {
  PgTranslationCache,
  type CacheRow,
  type Provider,
  type TranslationCache,
  type TranslationUnit,
} from '../../packages/db/src/translation-cache.js';

export { PgTranslationCache };
export type {
  CacheRow,
  CacheStats,
  Provider,
  TranslationCache,
  TranslationUnit,
} from '../../packages/db/src/translation-cache.js';

export interface TranslationOutcome {
  text: string;
  provider: Provider;
  glossaryHits: number;
  untranslated: string[];
  glossaryVersion: string | null;
}

export function sha256Hex(text: string): string {
  return createHash('sha256').update(normaliseSource(text), 'utf8').digest('hex');
}

/* -------------------------------------------------------------------------- */
/* Providers                                                                   */
/* -------------------------------------------------------------------------- */

export interface TranslationMemoryFile {
  version: string;
  source_locale: string;
  target_locale: string;
  entries: Record<string, string>;
}

export class TranslationMemory {
  readonly version: string;
  private readonly entries: Map<string, string>;

  constructor(data: TranslationMemoryFile) {
    this.version = data.version;
    this.entries = new Map();
    for (const [source, target] of Object.entries(data.entries)) {
      this.entries.set(normaliseSource(source), target);
    }
  }

  static load(path = new URL('./memory/en-ar.json', import.meta.url)): TranslationMemory {
    return new TranslationMemory(JSON.parse(readFileSync(path, 'utf8')) as TranslationMemoryFile);
  }

  get size(): number {
    return this.entries.size;
  }

  lookup(text: string): string | undefined {
    return this.entries.get(normaliseSource(text));
  }
}

export class AgentProvider {
  readonly name: Provider = 'agent-generated';

  constructor(
    private readonly memory: TranslationMemory,
    private readonly glossary: Glossary,
  ) {}

  translate(text: string): TranslationOutcome | undefined {
    const hit = this.memory.lookup(text);
    if (hit === undefined) return undefined;
    return {
      text: hit,
      provider: 'agent-generated',
      glossaryHits: this.glossary.match(text).hits,
      untranslated: [],
      glossaryVersion: this.glossary.version,
    };
  }
}

export class GlossaryProvider {
  readonly name: Provider = 'glossary';

  constructor(private readonly glossary: Glossary) {}

  translate(text: string): TranslationOutcome {
    const composed = this.glossary.compose(text);
    return {
      text: composed.text,
      provider: 'glossary',
      glossaryHits: composed.hits,
      untranslated: composed.untranslated,
      glossaryVersion: this.glossary.version,
    };
  }
}

export class GoogleTranslateProvider {
  readonly name: Provider = 'google-translate';

  constructor(
    private readonly apiKey: string | undefined,
    private readonly allowPaid: boolean,
    private readonly glossary: Glossary,
  ) {}

  /** Refuses loudly rather than silently falling back: a paid call is a decision. */
  assertConfigured(): void {
    if (!this.allowPaid) {
      throw new Error(
        'google-translate is off: set TRANSLATION_ALLOW_PAID=true to allow a paid call. ' +
          "The owner's order forbids paid services, so the manual path (memory/en-ar.json) is the default.",
      );
    }
    if (!this.apiKey) {
      throw new Error(
        'google-translate needs GOOGLE_TRANSLATE_API_KEY; none is stored for this project.',
      );
    }
  }

  async translate(
    text: string,
    sourceLocale: string,
    targetLocale: string,
  ): Promise<TranslationOutcome> {
    this.assertConfigured();
    const url = `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(this.apiKey ?? '')}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        q: [text],
        source: sourceLocale,
        target: targetLocale,
        format: 'text',
      }),
    });
    if (!response.ok) {
      throw new Error(
        `google-translate refused the call: ${response.status} ${await response.text()}`,
      );
    }
    const body = (await response.json()) as {
      data?: { translations?: { translatedText: string }[] };
    };
    const translated = body.data?.translations?.[0]?.translatedText;
    if (!translated) throw new Error('google-translate returned no translation');
    return {
      text: translated,
      provider: 'google-translate',
      glossaryHits: this.glossary.match(text).hits,
      untranslated: [],
      glossaryVersion: this.glossary.version,
    };
  }
}

/* -------------------------------------------------------------------------- */
/* The pipeline step                                                           */
/* -------------------------------------------------------------------------- */

export interface TranslateOptions {
  agent: AgentProvider;
  glossaryProvider: GlossaryProvider;
  google?: GoogleTranslateProvider;
}

/**
 * One unit, through the cache and then the providers.
 *
 * Returns the row to store. `reusedFrom` is set when the sentence already had an answer
 * in another unit; the provider is then whatever wrote that answer, which is why a reused
 * row says `manual` and points at its source row.
 */
export async function translateUnit(
  unit: TranslationUnit,
  cache: TranslationCache | undefined,
  options: TranslateOptions,
): Promise<CacheRow> {
  const sourceHash = sha256Hex(unit.sourceText);
  const base: Omit<
    CacheRow,
    'translatedText' | 'provider' | 'glossaryHits' | 'untranslatedTokens' | 'glossaryVersion'
  > = {
    ...unit,
    sourceHash,
    reusedFrom: null,
    verificationStatus: 'unverified',
  };

  if (cache) {
    const existing = await cache.findUnit(unit);
    if (existing) return existing;
    const shared = await cache.findByText(sourceHash, unit.targetLocale);
    if (shared) {
      return {
        ...base,
        translatedText: shared.translatedText,
        provider: shared.provider,
        glossaryVersion: shared.glossaryVersion,
        glossaryHits: shared.glossaryHits,
        untranslatedTokens: shared.untranslatedTokens,
        reusedFrom: shared.id ?? null,
      };
    }
  }

  const fromMemory = options.agent.translate(unit.sourceText);
  if (fromMemory) return { ...base, ...toColumns(fromMemory) };

  if (options.google) {
    const google = await options.google.translate(
      unit.sourceText,
      unit.sourceLocale,
      unit.targetLocale,
    );
    return { ...base, ...toColumns(google) };
  }

  return { ...base, ...toColumns(options.glossaryProvider.translate(unit.sourceText)) };
}

const toColumns = (
  outcome: TranslationOutcome,
): Pick<
  CacheRow,
  'translatedText' | 'provider' | 'glossaryHits' | 'untranslatedTokens' | 'glossaryVersion'
> => ({
  translatedText: outcome.text,
  provider: outcome.provider,
  glossaryHits: outcome.glossaryHits,
  untranslatedTokens: outcome.untranslated,
  glossaryVersion: outcome.glossaryVersion,
});

/* -------------------------------------------------------------------------- */
/* CLI                                                                         */
/* -------------------------------------------------------------------------- */

const usage = `translate - WP22 translation pipeline

  --text <sentence>        translate one sentence (no database needed)
  --locale <code>          target locale (default: ar)
  --provider <name>        agent | glossary | google-translate (default: agent, then glossary)
  --check                  validate glossary.json and memory/en-ar.json
  --stats                  cache counts, by provider, status and locale (needs DATABASE_URL)
  --sample [n]             build the configuration sample (default 200); add --write to cache it
  --write                  write the sample into translation_cache
  --out <path>             where --sample writes its JSON (default docs/evidence/translation/sample-200.json)
`;

function argValue(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  const glossary = Glossary.load();
  const memory = TranslationMemory.load();
  const agent = new AgentProvider(memory, glossary);
  const glossaryProvider = new GlossaryProvider(glossary);

  if (argv.includes('--help') || argv.length === 0) {
    process.stdout.write(usage);
    return 0;
  }

  if (argv.includes('--check')) {
    const problems: string[] = [];
    if (glossary.termCount < 100) {
      problems.push(`glossary holds ${glossary.termCount} terms, the order asks for 100+`);
    }
    const seen = new Set<string>();
    for (const term of glossary.terms) {
      const key = term.en.toLowerCase();
      if (seen.has(key)) problems.push(`glossary repeats the term "${term.en}"`);
      seen.add(key);
    }
    if (memory.size === 0) problems.push('the translation memory is empty');
    process.stdout.write(
      `glossary ${glossary.version}: ${glossary.termCount} terms, ${glossary.keptCount} kept in Latin\n` +
        `memory ${memory.version}: ${memory.size} sentences\n` +
        (problems.length
          ? `problems:\n  ${problems.join('\n  ')}\n`
          : 'both files are well formed\n'),
    );
    return problems.length ? 1 : 0;
  }

  const text = argValue(argv, '--text');
  if (text !== undefined) {
    const locale = argValue(argv, '--locale') ?? 'ar';
    const provider = argValue(argv, '--provider') ?? 'agent';
    if (locale !== 'ar')
      throw new Error(`only ar is supported by the committed glossary; got ${locale}`);
    if (provider === 'glossary') {
      const outcome = glossaryProvider.translate(text);
      process.stdout.write(JSON.stringify(outcome, null, 2) + '\n');
      return 0;
    }
    if (provider === 'google-translate') {
      const google = new GoogleTranslateProvider(
        process.env.GOOGLE_TRANSLATE_API_KEY,
        process.env.TRANSLATION_ALLOW_PAID === 'true',
        glossary,
      );
      process.stdout.write(
        JSON.stringify(await google.translate(text, 'en', locale), null, 2) + '\n',
      );
      return 0;
    }
    const outcome = agent.translate(text) ?? glossaryProvider.translate(text);
    process.stdout.write(JSON.stringify(outcome, null, 2) + '\n');
    return 0;
  }

  if (argv.includes('--stats')) {
    const cache = new PgTranslationCache();
    await cache.connect();
    try {
      process.stdout.write(JSON.stringify(await cache.stats(), null, 2) + '\n');
    } finally {
      await cache.close();
    }
    return 0;
  }

  if (argv.includes('--sample')) {
    const { runSample } = await import('./sample.js');
    return runSample(argv, { glossary, memory });
  }

  process.stdout.write(usage);
  return 1;
}

const invokedDirectly = process.argv[1]?.endsWith('translator.ts') ?? false;
if (invokedDirectly) {
  main().then(
    (code) => process.exit(code),
    (error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exit(1);
    },
  );
}
