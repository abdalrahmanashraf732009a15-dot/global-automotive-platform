/**
 * Identity helpers for the engine rows the catalogue import writes (0051).
 *
 * Before 0051 an engine's identity in this importer was a fabricated factory code:
 * `shortCode(make-model-engine name)` written into `engines.engine_code`, a NOT NULL
 * column, so every record had to claim one. The code was not published by anyone; it was
 * the record's identity dressed as an OEM fact.
 *
 * 0051 separates the two. `engine_code` now carries only a code a source states, and NULL
 * when none does; `import_key` carries the importer's own identity, which is what a
 * re-import looks up. Both halves of the old code live here as `legacyEngineCode`, used
 * only to recognise a row an earlier import wrote and adopt it, never to write a code.
 *
 * `slug` and `shortCode` live here, and the importer imports them, because the legacy code
 * has to be reproduced byte for byte: a second copy in the importer could drift from this
 * one and the adoption would stop matching, silently, on the first run after the change.
 */
import { createHash } from 'node:crypto';

/* Identity slug: combining marks fold away, so Citroën and Citroen are
   one brand/model identity (citroen), not citroe-n beside citroen. */
export const slug = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ß/g, 'ss')
    .replace(/ł/g, 'l')
    .replace(/ø/g, 'o')
    .replace(/đ/g, 'd')
    .replace(/ð/g, 'd')
    .replace(/þ/g, 'th')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

/* The pre-fold slug, kept only where byte-for-byte reproduction is the
   point: the fabricated pre-0051 engine code and the import-key stem a
   row written before the fold already carries. */
const legacySlug = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

/* Codes are short columns: engine_code and transmissions.code are varchar(40),
   generations.code varchar(40), drivetrains.code varchar(10). A readable stem
   plus a short hash keeps them unique and inside each column. */
export const shortCode = (text, max = 40) => {
  const h = createHash('sha1').update(text).digest('hex').slice(0, 6);
  return `${legacySlug(text).slice(0, Math.max(1, max - 7))}-${h}`;
};

/**
 * The record's engine identity, as this catalogue states it: who made the car, which
 * model, and which engine the record names. A record that names no engine falls back to
 * its trim, which is how two trims of one model with different engines stay two engines.
 *
 * Capacity, fuel and aspiration are deliberately absent: they describe an engine, they do
 * not identify one, and two engines that share them must never be merged on that basis.
 */
const legacyEngineIdentity = (r) =>
  `${r.make}|${r.model}|${r.engine?.name?.trim() ? r.engine.name : (r.trim ?? '')}`;
/* Make/model spelling punctuation and case are not identity («500 X» =
   «500X», Citroën = Citroen); the engine name keeps its punctuation
   («1.6L» is not «16L») and folds only case/whitespace. */
/* Unicode letters/numbers are identity too: slug() deletes Arabic, so
   تويوتا/كورولا and هوندا/سيفيك both folded to empty and merged, and its
   60-char cut merged models differing only after it. Fold marks and the
   Latin letters NFKD does not decompose, keep every letter/number. */
const foldIdentityPart = (value) =>
  String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/æ/gi, 'ae')
    .replace(/œ/gi, 'oe')
    .replace(/ß/g, 'ss')
    .replace(/ł/gi, 'l')
    .replace(/ø/gi, 'o')
    .replace(/đ/gi, 'd')
    .replace(/ð/gi, 'd')
    .replace(/þ/gi, 'th')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
const engineNameOf = (r) => {
  const name = typeof r.engine?.name === 'string' ? r.engine.name.trim() : '';
  return name || (typeof r.trim === 'string' ? r.trim.trim() : '');
};
const engineIdentity = (r) =>
  `${foldIdentityPart(r.make)}|${foldIdentityPart(r.model)}|` +
  `${engineNameOf(r).toLowerCase().replace(/\s+/g, ' ')}`;

/**
 * The stable, unique import identity of the engine row for a record (0051).
 *
 * Scoped by the source system, so two catalogues can never claim one key, and derived only
 * from the record's own naming, so the same record always produces the same key and a
 * re-import finds the row it wrote. It is not an OEM code, is never displayed and is never
 * read as one.
 *
 * @param {{ make: string, model: string, trim?: string | null, engine?: { name?: string | null } }} record
 * @param {string} sourceSystem e.g. `cars-pass`
 * @returns {string} at most 10 + 40 + 1 + 16 characters, inside `varchar(120)`
 */
export function engineImportKey(record, sourceSystem) {
  const identity = engineIdentity(record);
  const stem = legacySlug(identity).slice(0, 40) || 'engine';
  const hash = createHash('sha256').update(identity).digest('hex').slice(0, 16);
  return `${sourceSystem}:${stem}-${hash}`;
}

/** The pre-fold import key, used only to adopt a row an earlier import wrote. */
export function legacyEngineImportKey(record, sourceSystem) {
  const identity = legacyEngineIdentity(record);
  const stem = legacySlug(identity).slice(0, 40) || 'engine';
  const hash = createHash('sha256').update(identity).digest('hex').slice(0, 16);
  return `${sourceSystem}:${stem}-${hash}`;
}

/**
 * The code this importer fabricated for the same record before 0051.
 *
 * Used only to find a row an earlier import wrote, so it can be adopted instead of
 * duplicated. A stored `engine_code` equal to this string is proof the row is this
 * record's own; it is then cleared, because it was never a factory code.
 *
 * @param {{ make: string, model: string, trim?: string | null, engine?: { name?: string | null } }} record
 * @returns {string}
 */
export function legacyEngineCode(record) {
  return shortCode(
    `${record.make}-${record.model}-${record.engine?.name?.trim() ? record.engine.name : record.trim}`,
  );
}

/**
 * Every spelling of the fabricated code this record's folded identity may
 * already carry: the old code hashed the literal spelling, so «500X» and
 * «500 X» (or a case change) produced different codes for one engine.
 * Candidates vary spacing/punctuation in make/model and case of the whole
 * string; adoption still requires an exact stored-code match.
 */
export function legacyEngineCodes(record) {
  const engine = record.engine?.name?.trim() ? record.engine.name : record.trim;
  const variants = new Set();
  const squash = (v) => String(v ?? '').replace(/[^\p{L}\p{N}]+/gu, '');
  /* Make/model only: a pre-fold row may carry the de-accented spelling
     (Citroen for Citroën, Aeon for Æon). The engine name itself is never
     squashed or de-accented here — «1.6L» must not adopt a «16L» row. */
  const deaccent = (v) =>
    String(v ?? '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/æ/gi, 'ae')
      .replace(/œ/gi, 'oe')
      .replace(/ß/gi, 'ss')
      .replace(/ł/gi, 'l')
      .replace(/ø/gi, 'o')
      .replace(/đ/gi, 'd')
      .replace(/ð/gi, 'd')
      .replace(/þ/gi, 'th');
  const title = (v) =>
    String(v ?? '').replace(
      /\p{L}[\p{L}\p{N}]*/gu,
      (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(),
    );
  const cases = (v) => [v, String(v ?? '').toLowerCase(), String(v ?? '').toUpperCase(), title(v)];
  for (const makeBase of [
    record.make,
    squash(record.make),
    deaccent(record.make),
    squash(deaccent(record.make)),
  ])
    for (const modelBase of [
      record.model,
      squash(record.model),
      deaccent(record.model),
      squash(deaccent(record.model)),
    ])
      for (const nameBase of [engine])
        for (const make of cases(makeBase))
          for (const model of cases(modelBase))
            for (const name of cases(nameBase)) variants.add(shortCode(`${make}-${model}-${name}`));
  return [...variants];
}

/**
 * The factory code a record states, or NULL.
 *
 * Nothing is generated, trimmed into shape or cut to fit: a code is stored exactly as the
 * record states it, and a code too long for the column is refused rather than truncated,
 * because half a code is a different code.
 *
 * @param {{ id?: string, engine?: { code?: unknown } }} record
 * @param {number} max the column width (`engines.engine_code` is varchar(40))
 * @returns {string | null}
 */
export function statedEngineCode(record, max = 40) {
  const stated = typeof record.engine?.code === 'string' ? record.engine.code.trim() : '';
  if (!stated) return null;
  if (stated.length > max) {
    throw new Error(
      `engine.code for record ${record.id ?? '<no id>'} is ${stated.length} characters and the column holds ${max}; cutting it would store a different code`,
    );
  }
  return stated;
}
