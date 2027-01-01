/**
 * Internal live-catalogue model export (the "595 export").
 *
 * The counted catalogue — 595 distinct models / 3063 configurations /
 * 61 brands — exists in no repository file, so matching the candidate pool
 * against it needs an export from the live database itself: every brand,
 * model and slug, grouped with body style, distinct model years and configuration count, so a
 * candidate is never duplicated under a second name. This module is that
 * export's read half. It is internal tooling: it reads through a read-only
 * transaction, writes nothing to the database, prints no connection string,
 * and its output file is for the reviewer matching work, not publication.
 *
 * Only baseline columns are read (brands, vehicle_models, and the
 * generation/production-year/trim chain for configuration counts), because
 * the production applied level of the later migrations is not proven from
 * the repository; an export that required 0064 columns could fail against
 * the very database it exists to read. Active model aliases are included when the
 * 0064 table is present and reported as absent when it is not — never
 * guessed.
 */
import { createHash } from 'node:crypto';
import {
  foldBrandAlias,
  foldHomoglyphs,
  stripModelIdentityTokens,
  gluedBrandRest,
  knownBrandKey,
  stripBrandPrefixTokens,
} from './pending-models.mjs';

const modelColumns = (activeOnly) => `
  SELECT b.name AS brand_name, b.slug AS brand_slug,
         b.is_active AS brand_active, mf.is_active AS manufacturer_active,
         m.id::text AS model_id, m.name AS model_name, m.slug AS model_slug,
         (SELECT COALESCE(array_agg(DISTINCT tr.value ORDER BY tr.value), ARRAY[]::text[])
            FROM public.translations tr
           WHERE tr.entity_type = 'vehicle_model' AND tr.entity_id = m.id
             AND tr.field = 'name' AND tr.locale_code = 'ar') AS name_ar_values,
         m.body_style, m.segment, m.status::text AS status,
         COALESCE(
           array_agg(DISTINCT py.model_year ORDER BY py.model_year)
             FILTER (WHERE py.model_year IS NOT NULL AND vc.id IS NOT NULL${activeOnly ? " AND vc.lifecycle = 'active' AND t.lifecycle = 'active'" : ''}),
           ARRAY[]::integer[]
         ) AS years,
         count(DISTINCT vc.id)${activeOnly ? " FILTER (WHERE vc.lifecycle = 'active' AND t.lifecycle = 'active')" : ''}::int AS configurations,
         count(DISTINCT vc.id) FILTER (WHERE py.id IS NOT NULL AND py.model_year IS NULL${activeOnly ? " AND vc.lifecycle = 'active' AND t.lifecycle = 'active'" : ''})::int AS unknown_year_configurations,
         count(DISTINCT vc.id) FILTER (WHERE vc.verification_status IN ('rejected', 'deprecated')${activeOnly ? " AND vc.lifecycle = 'active' AND t.lifecycle = 'active'" : ''})::int AS rejected_deprecated_configurations
    FROM public.vehicle_models m
    JOIN public.brands b ON b.id = m.brand_id
    JOIN public.manufacturers mf ON mf.id = b.manufacturer_id`;
const MODEL_GROUP_ORDER = `
   GROUP BY b.name, b.slug, b.is_active, mf.is_active, m.id, m.name, m.slug,
            m.body_style, m.segment, m.status
   ORDER BY b.slug, m.slug`;

/** Baseline chain, for a database before 0053 added production_years.model_id. */
export const LIVE_MODELS_QUERY = `${modelColumns(false)}
    LEFT JOIN public.generations g ON g.model_id = m.id
    LEFT JOIN public.production_years py ON py.generation_id = g.id
    LEFT JOIN public.trims t ON t.production_year_id = py.id
    LEFT JOIN public.vehicle_configurations vc ON vc.trim_id = t.id${MODEL_GROUP_ORDER}`;

/**
 * 0053+ chain: production years link to the model directly, including rows
 * whose generation is honestly unrecorded. Reading only through generations
 * would lose those years and their configurations.
 */
export const LIVE_MODELS_DIRECT_YEARS_QUERY = `${modelColumns(false)}
    LEFT JOIN public.production_years py ON py.model_id = m.id
    LEFT JOIN public.trims t ON t.production_year_id = py.id
    LEFT JOIN public.vehicle_configurations vc ON vc.trim_id = t.id${MODEL_GROUP_ORDER}`;

/* 0057+ chain: retired (superseded/withdrawn) trims and configurations are
   not part of the counted catalogue; counting them would let a database
   reach 3063 on paper while the active catalogue is smaller. */
export const LIVE_MODELS_ACTIVE_QUERY = `${modelColumns(true)}
    LEFT JOIN public.generations g ON g.model_id = m.id
    LEFT JOIN public.production_years py ON py.generation_id = g.id
    LEFT JOIN public.trims t ON t.production_year_id = py.id
    LEFT JOIN public.vehicle_configurations vc ON vc.trim_id = t.id${MODEL_GROUP_ORDER}`;
export const LIVE_MODELS_DIRECT_YEARS_ACTIVE_QUERY = `${modelColumns(true)}
    LEFT JOIN public.production_years py ON py.model_id = m.id
    LEFT JOIN public.trims t ON t.production_year_id = py.id
    LEFT JOIN public.vehicle_configurations vc ON vc.trim_id = t.id${MODEL_GROUP_ORDER}`;

export const LIVE_ALIASES_QUERY = `
  SELECT m.slug AS model_slug, b.slug AS brand_slug,
         ab.slug AS alias_brand_slug,
         a.alias_name, a.alias_name_ar, a.normalized_alias, a.alias_type, a.market
    FROM public.model_aliases a
    JOIN public.vehicle_models m ON m.id = a.model_id
    JOIN public.brands b ON b.id = m.brand_id
    LEFT JOIN public.brands ab ON ab.id = a.brand_id
   WHERE a.status = 'active'
   ORDER BY b.slug, m.slug, a.alias_name`;

/* Collision detection folds harder than the stored normalized_alias key:
   Citroën/Citroen and كُورولا/كورولا are one identity for matching even
   though the 0064 database function (mirrored by normalizeModelAlias below
   for the stored field) keeps them apart. */
export function normalizeIdentityKey(raw) {
  return foldHomoglyphs(raw)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/ـ/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/ی/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/ڤ/g, 'ف')
    .replace(/پ/g, 'ب')
    .replace(/چ/g, 'ج')
    .replace(/گ/g, 'ك')
    .replace(/æ/gi, 'ae')
    .replace(/œ/gi, 'oe')
    .replace(/ß/gi, 'ss')
    .replace(/ł/gi, 'l')
    .replace(/ø/gi, 'o')
    .replace(/đ/gi, 'd')
    .replace(/ð/gi, 'd')
    .replace(/þ/gi, 'th')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

const CORPORATE_SUFFIXES = new Set([
  'motor',
  'motors',
  'automobile',
  'automobiles',
  'automotive',
  'auto',
  'cars',
  'vehicles',
  'mobility',
  'company',
  'co',
  'corporation',
  'corp',
  'limited',
  'ltd',
  'llc',
  'inc',
  'group',
  'holdings',
  'gmbh',
  'trucks',
  'sa',
  'ag',
  'bv',
]);

function identityTokens(value) {
  return String(value ?? '')
    .split(/[^\p{L}\p{N}]+/u)
    .map((token) => normalizeIdentityKey(token))
    .filter(Boolean);
}

/* «Toyota Motor Corporation» and «Kia Corporation» are Toyota and Kia:
   a legal suffix is not a second brand splitting the live 595. */
function normalizeBrandIdentity(value) {
  const tokens = identityTokens(value).filter((token) => !CORPORATE_SUFFIXES.has(token));
  /* «Chevy» beside «Chevrolet» (likewise VW, Mercedes) is one brand, not a
     second row inflating the 61 or splitting a held model's identity. */
  return knownBrandKey(value) || foldBrandAlias(tokens.join('')) || normalizeIdentityKey(value);
}

/* "Toyota Corolla" and "Corolla" under Toyota are one matching identity,
   as are slug spellings; strip the brand only at a token boundary so MG5
   never collapses onto a model named "5". */
function identityKeys(value, brand, brandSlug) {
  const tokens = identityTokens(value);
  const keys = new Set([normalizeIdentityKey(value)]);
  /* «New Corolla» / «2024 Corolla» beside «Corolla» is one identity for
     matching, not a second live model inflating the 595. */
  let qualified = tokens;
  while (
    qualified.length > 1 &&
    (['new', 'all', 'next', 'generation', 'gen', 'my', 'the'].includes(qualified[0]) ||
      /^(19|20)\d{2}$/.test(qualified[0]))
  )
    qualified = qualified.slice(1);
  if (qualified.length && qualified.length < tokens.length) keys.add(qualified.join(''));
  const bodiless = stripModelIdentityTokens(qualified);
  if (bodiless.length && bodiless.length < qualified.length) keys.add(bodiless.join(''));
  for (const brandValue of [brand, brandSlug]) {
    /* Every brand spelling strips: «Chevy Cruze»/«chevy-cruze» under
       Chevrolet is Cruze, so it collides with the branded spelling
       instead of passing as a second live model. */
    for (const base of [tokens, qualified, bodiless]) {
      const rest = stripBrandPrefixTokens(base, brandValue, identityTokens);
      if (rest.length && rest.length < base.length) keys.add(rest.join(''));
      const restBodiless = stripModelIdentityTokens(rest);
      if (restBodiless.length && restBodiless.length < rest.length) keys.add(restBodiless.join(''));
      /* «Corolla Toyota» / «corolla-toyota»: the brand trailing the model
         is the same identity, not a second live model. */
      const brandTokens = identityTokens(brandValue);
      if (
        brandTokens.length &&
        base.length > brandTokens.length &&
        brandTokens.every((t, i) => base[base.length - brandTokens.length + i] === t)
      ) {
        const head = base.slice(0, -brandTokens.length);
        keys.add(head.join(''));
        const headBodiless = stripModelIdentityTokens(head);
        if (headBodiless.length && headBodiless.length < head.length)
          keys.add(headBodiless.join(''));
      }
    }
    const glued = gluedBrandRest(normalizeIdentityKey(value), brandValue);
    if (glued) keys.add(glued);
  }
  return [...keys].filter(Boolean);
}

export function normalizeModelAlias(raw) {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
}

/** Shape the export document from query rows. Pure: no I/O, no clock. */
export function buildLiveModelsExport(modelRows, aliasRows, exportedAt, metadata = {}) {
  const aliasesByModel = new Map();
  for (const alias of aliasRows ?? []) {
    if (
      alias.alias_brand_slug !== undefined &&
      alias.alias_brand_slug !== null &&
      alias.alias_brand_slug !== alias.brand_slug
    ) {
      throw new Error(
        `alias "${alias.alias_name}" for ${alias.brand_slug}/${alias.model_slug} carries ` +
          `brand ${alias.alias_brand_slug}; refusing to export it under the model's brand`,
      );
    }
    const key = `${alias.brand_slug}/${alias.model_slug}`;
    if (!aliasesByModel.has(key)) aliasesByModel.set(key, []);
    const normalizedName = alias.normalized_alias ?? normalizeModelAlias(alias.alias_name);
    if (!normalizedName || normalizedName !== normalizeModelAlias(alias.alias_name)) {
      throw new Error(
        `alias "${alias.alias_name}" for ${key} has normalized_alias ` +
          `${JSON.stringify(alias.normalized_alias)}; refusing an identity key that does not match 0064 normalization`,
      );
    }
    aliasesByModel.get(key).push({
      name: alias.alias_name,
      normalizedName,
      nameAr: alias.alias_name_ar ?? null,
      normalizedNameAr: alias.alias_name_ar ? normalizeModelAlias(alias.alias_name_ar) : null,
      type: alias.alias_type ?? null,
      market: alias.market ?? null,
    });
  }
  /* The queries always select the visibility split; a row missing it is
     not a row the export read, and inventing active/zero would hide
     invisible rows inside the totals the split exists to expose. */
  for (const row of modelRows) {
    for (const [snake, camel] of [
      ['brand_active', 'brandActive'],
      ['manufacturer_active', 'manufacturerActive'],
      ['rejected_deprecated_configurations', 'rejectedDeprecatedConfigurations'],
      ['unknown_year_configurations', 'unknownYearConfigurations'],
    ]) {
      if (row[snake] === undefined && row[camel] === undefined)
        throw new Error(
          `live export row ${row.brand_slug}/${row.model_slug} is missing ${snake}; refusing to invent its visibility`,
        );
    }
  }
  const models = modelRows.map((row) => ({
    brand: row.brand_name,
    brandSlug: row.brand_slug,
    model: row.model_name,
    /* The Arabic name search itself reads (translations vehicle_model/
       name/ar): without it a candidate carrying that name cannot match
       and duplicates the live model. */
    nameAr:
      (Array.isArray(row.name_ar_values) ? row.name_ar_values[0] : null) ?? row.nameAr ?? null,
    nameArValues: Array.isArray(row.name_ar_values)
      ? row.name_ar_values
      : row.nameAr
        ? [row.nameAr]
        : [],
    modelSlug: row.model_slug,
    modelId: row.model_id,
    brandActive: row.brand_active ?? row.brandActive,
    manufacturerActive: row.manufacturer_active ?? row.manufacturerActive,
    rejectedDeprecatedConfigurations:
      row.rejected_deprecated_configurations ?? row.rejectedDeprecatedConfigurations,
    bodyStyle: row.body_style ?? null,
    segment: row.segment ?? null,
    status: row.status,
    years: (() => {
      const years = (row.years ?? [])
        .filter((year) => year !== null && year !== undefined)
        .map((year) => Number(year));
      // An invalid year is data the matching input must not silently lose:
      // on a pre-0007 database there is no 1900-2100 constraint to catch it.
      if (years.some((year) => !Number.isInteger(year) || year < 1900 || year > 2100)) {
        throw new Error(
          `invalid model year in live export for ${row.brand_slug}/${row.model_slug}: ` +
            `${JSON.stringify(row.years)}; refusing to drop it silently`,
        );
      }
      return [...new Set(years)].sort((a, b) => a - b);
    })(),
    configurations: row.configurations,
    unknownYearConfigurations: row.unknown_year_configurations ?? row.unknownYearConfigurations,
    aliases: aliasesByModel.get(`${row.brand_slug}/${row.model_slug}`) ?? [],
  }));
  /* Map counters: a bodyStyle/status literally named "__proto__" or
     "constructor" is data, not prototype machinery to swallow the count. */
  const byStatusMap = new Map();
  const byBodyStyleMap = new Map();
  for (const model of models) {
    byStatusMap.set(model.status, (byStatusMap.get(model.status) ?? 0) + 1);
    const body = model.bodyStyle ?? 'not_recorded';
    byBodyStyleMap.set(body, (byBodyStyleMap.get(body) ?? 0) + 1);
  }
  const byStatus = Object.fromEntries(byStatusMap);
  const byBodyStyle = Object.fromEntries(byBodyStyleMap);
  /* The brand total is recomputed from the exported brand slug list, never
     trusted as a bare number: a document claiming 61 brands over one
     brand's models must not pass matching. Brands without models ride as
     slugs so the total stays provable. */
  const brandSlugs = [...new Set(metadata.brandSlugs ?? models.map((m) => m.brandSlug))].sort();
  if (metadata.brandsTotal != null && metadata.brandsTotal !== brandSlugs.length) {
    throw new Error(
      `live export brandsTotal ${metadata.brandsTotal} does not match ${brandSlugs.length} exported brand slugs; refusing an unprovable brand count`,
    );
  }
  return {
    kind: 'vision-live-models-export',
    internal: true,
    exportedAt,
    source: {
      label: metadata.sourceLabel ?? null,
      environment: metadata.environment ?? null,
      commit: metadata.commit ?? null,
      /* Hash of the database instance identity read in the same
         transaction, so the document is bound to one database and a
         relabelled export from another instance is visible. */
      databaseFingerprint: metadata.databaseFingerprint ?? null,
    },
    migrationHead: metadata.migrationHead ?? null,
    appliedMigrations: metadata.appliedMigrations ?? null,
    /* Which chain counted configurations: legacy/direct years x all/active
       lifecycle rows. Recorded so the reviewer can prove the count was
       active-only when 0057 is applied, not merely trust the total. When
       the caller records applied migrations but no mode, the head decides:
       a database at 0064 necessarily passed 0053/0057, so defaulting to
       the legacy chain would write a document its own record refutes. */
    countingMode:
      metadata.countingMode ??
      (() => {
        const head = Math.max(
          0,
          ...(Array.isArray(metadata.appliedMigrations)
            ? metadata.appliedMigrations.map((name) => Number.parseInt(name, 10) || 0)
            : []),
        );
        if (head >= 57) return 'direct_years_active';
        if (head >= 53) return 'direct_years_all';
        return 'legacy_generations_all';
      })(),
    counts: {
      brands: brandSlugs.length,
      brandsWithModels: new Set(models.map((m) => m.brandSlug)).size,
      models: models.length,
      configurations: models.reduce((sum, m) => sum + m.configurations, 0),
      aliases: aliasRows === null ? null : aliasRows.length,
      modelYears: models.reduce((sum, m) => sum + m.years.length, 0),
      modelsWithYears: models.filter((m) => m.years.length > 0).length,
      unknownYearConfigurations: models.reduce((sum, m) => sum + m.unknownYearConfigurations, 0),
      /* Visibility breakdown: models under an inactive brand/manufacturer
         and rejected/deprecated configurations are excluded from public
         search, so a total reached only with them must be visible in the
         document, never silently counted as live. */
      modelsUnderInactiveBrand: models.filter((m) => m.brandActive === false).length,
      modelsUnderInactiveManufacturer: models.filter((m) => m.manufacturerActive === false).length,
      rejectedDeprecatedConfigurations: models.reduce(
        (sum, m) => sum + m.rejectedDeprecatedConfigurations,
        0,
      ),
      modelsByStatus: byStatus,
      modelsByBodyStyle: byBodyStyle,
    },
    aliasesTablePresent: aliasRows !== null,
    aliasesStatus: aliasRows === null ? 'absent' : 'present',
    aliasesReport:
      aliasRows === null
        ? 'model_aliases table absent (0064 not applied); aliases were not exported and must not be treated as empty'
        : `model_aliases table present; ${aliasRows.length} active alias(es) exported`,
    brandSlugs,
    models,
  };
}

/** Hard-fail assertions for the internal matching input. */
export function validateLiveModelsExport(document, expected = {}) {
  if (!document || typeof document !== 'object' || Array.isArray(document))
    throw new Error('live export document must be an object');
  if (!Array.isArray(document.models)) throw new Error('live export models must be an array');
  if (!document.counts || typeof document.counts !== 'object' || Array.isArray(document.counts))
    throw new Error('live export counts must be an object');
  for (const model of document.models) {
    if (!model || typeof model !== 'object' || Array.isArray(model))
      throw new Error('live export every model must be an object');
    if (!Array.isArray(model.aliases))
      throw new Error('live export model aliases must be an array (present, never deleted)');
    for (const field of [
      'brandActive',
      'manufacturerActive',
      'rejectedDeprecatedConfigurations',
      'unknownYearConfigurations',
      'years',
      'bodyStyle',
      'segment',
      /* Arabic identity is part of the document the builder emits;
         deleting it must not pass matching with less identity. */
      'nameAr',
      'nameArValues',
    ]) {
      if (!(field in model))
        throw new Error(`live export model ${field} is required; deleting it must not pass`);
    }
    for (const alias of model.aliases ?? []) {
      if (!alias || typeof alias !== 'object' || Array.isArray(alias))
        throw new Error('live export every alias must be an object');
      for (const field of [
        'name',
        'nameAr',
        'normalizedName',
        'normalizedNameAr',
        'type',
        'market',
      ]) {
        if (!(field in alias))
          throw new Error(`live export alias ${field} is required; deleting it must not pass`);
      }
    }
    if (
      !Array.isArray(model.nameArValues) ||
      model.nameArValues.some(
        (value) =>
          typeof value !== 'string' ||
          !value.trim() ||
          /* A real Arabic letter, not tatweel/digits alone («ـ», «١٢٣»),
             a placeholder («مجهول»), or a value with no identity keys:
             the Arabic name is a matching input and a hollow one must
             not pass as present. */
          !/[\u0621-\u063A\u0641-\u064A\u066E-\u06D3]/.test(value) ||
          value
            .trim()
            .split(/[^\p{L}\p{N}]+/u)
            .some((token) => ['مجهول', 'معروف'].includes(token)) ||
          identityKeys(value, model.brand, model.brandSlug).length === 0,
      ) ||
      new Set(model.nameArValues).size !== model.nameArValues.length
    )
      throw new Error('live export nameArValues must be distinct non-empty Arabic names');
    if (identityKeys(model.model, model.brand, model.brandSlug).length === 0)
      throw new Error(
        `live export model identity field carries no identity: ${model.brandSlug}/${model.modelSlug}`,
      );
    if (model.nameAr !== (model.nameArValues[0] ?? null))
      throw new Error('live export nameAr contradicts nameArValues');
  }
  const seen = new Set();
  const duplicates = [];
  for (const model of document.models) {
    const key = `${model.brandSlug}/${model.modelSlug}`;
    if (seen.has(key)) duplicates.push(key);
    seen.add(key);
  }
  for (const model of document.models) {
    const years = model.years ?? [];
    const valid =
      Array.isArray(years) &&
      years.every((year) => Number.isInteger(year) && year >= 1900 && year <= 2100) &&
      years.every((year, index) => index === 0 || year > years[index - 1]);
    if (!valid)
      throw new Error(
        `live export years for ${model.brandSlug}/${model.modelSlug} are not distinct sorted model years`,
      );
  }
  if (duplicates.length > 0) {
    throw new Error(
      `duplicate brand/model slugs in live export: ${[...new Set(duplicates)].join(', ')}`,
    );
  }
  /* Counts are recomputed from the rows, never trusted: a document whose
     counts merely claim 595/61/3063 over fewer or duplicated rows must not
     pass the matching gate. */
  const seenIds = new Set();
  for (const model of document.models) {
    for (const field of ['modelId', 'brand', 'model', 'brandSlug', 'modelSlug', 'status']) {
      if (typeof model[field] !== 'string' || !model[field].trim())
        throw new Error(`live export model identity field ${field} missing or blank`);
    }
    if (model.modelId !== undefined && model.modelId !== null) {
      /* UUID case is spelling, not identity. */
      const foldedId = String(model.modelId).trim().toLowerCase();
      if (seenIds.has(foldedId))
        throw new Error(`duplicate modelId in live export: ${model.modelId}`);
      seenIds.add(foldedId);
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(model.modelId))
      throw new Error(`live export modelId is not a UUID: ${model.brandSlug}/${model.modelSlug}`);
    const placeholder = (value) =>
      String(value)
        .trim()
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .some((token) =>
          [
            'unknown',
            'missing',
            'tbd',
            'tba',
            'pending',
            'none',
            'unassigned',
            'na',
            'test',
            'مجهول',
            'معروف',
          ].includes(token),
        );
    if (placeholder(model.brand) || placeholder(model.model))
      throw new Error(`live export placeholder identity: ${model.brandSlug}/${model.modelSlug}`);
    if (!['draft', 'in_review', 'published', 'archived'].includes(model.status))
      throw new Error(
        `live export status ${JSON.stringify(model.status)} is not a publish_status for ${model.brandSlug}/${model.modelSlug}`,
      );
    if (!Number.isInteger(model.configurations) || model.configurations < 0)
      throw new Error(
        `live export configurations invalid for ${model.brandSlug}/${model.modelSlug}`,
      );
    /* The visibility split must be possible rows, not paper totals: a
       rejected/deprecated count above the model's configurations, or a
       non-boolean active flag read as active, would hide invisible rows
       inside the 595/3063 totals the split exists to expose. */
    if (
      !Number.isInteger(model.rejectedDeprecatedConfigurations) ||
      model.rejectedDeprecatedConfigurations < 0 ||
      model.rejectedDeprecatedConfigurations > model.configurations
    )
      throw new Error(
        `live export rejectedDeprecatedConfigurations invalid for ${model.brandSlug}/${model.modelSlug}`,
      );
    for (const field of ['brandActive', 'manufacturerActive']) {
      if (typeof model[field] !== 'boolean')
        throw new Error(
          `live export ${field} is not boolean for ${model.brandSlug}/${model.modelSlug}`,
        );
    }
  }
  const recomputed = {
    models: document.models.length,
    brandsWithModels: new Set(document.models.map((m) => m.brandSlug)).size,
    configurations: document.models.reduce((sum, m) => sum + m.configurations, 0),
    modelYears: document.models.reduce((sum, m) => sum + (m.years?.length ?? 0), 0),
    modelsWithYears: document.models.filter((m) => (m.years?.length ?? 0) > 0).length,
    unknownYearConfigurations: document.models.reduce(
      (sum, m) => sum + (m.unknownYearConfigurations ?? 0),
      0,
    ),
    modelsUnderInactiveBrand: document.models.filter((m) => m.brandActive === false).length,
    modelsUnderInactiveManufacturer: document.models.filter((m) => m.manufacturerActive === false)
      .length,
    rejectedDeprecatedConfigurations: document.models.reduce(
      (sum, m) => sum + (m.rejectedDeprecatedConfigurations ?? 0),
      0,
    ),
  };
  for (const [field, value] of Object.entries(recomputed)) {
    /* Counts are recomputed, never trusted — and never optional: a
       document that simply deletes its counts must not pass matching. */
    if (document.counts[field] === undefined)
      throw new Error(`live export counts.${field} is required`);
    if (document.counts[field] !== value)
      throw new Error(
        `live export counts.${field} ${document.counts[field]} does not match ${value} recomputed from rows`,
      );
  }
  if (document.counts.brands === undefined)
    throw new Error('live export counts.brands is required');
  if (!Array.isArray(document.brandSlugs))
    throw new Error('live export brandSlugs is required so counts.brands can be recomputed');
  const brandSlugSet = new Set();
  for (const slug of document.brandSlugs) {
    if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
      throw new Error(`live export brandSlugs carries a non-slug: ${JSON.stringify(slug)}`);
    if (brandSlugSet.has(slug)) throw new Error(`live export brandSlugs duplicates ${slug}`);
    brandSlugSet.add(slug);
    /* An empty brand that is the same normalized identity as a real one
       (toyota beside toyota-motor-corporation) must not inflate the brand
       count toward 61 on paper. */
    const identity = normalizeBrandIdentity(slug);
    if (!identity) throw new Error(`live export brandSlug ${slug} has an empty identity`);
    if (
      slug
        .split('-')
        .some((token) =>
          [
            'unknown',
            'missing',
            'tbd',
            'tba',
            'pending',
            'none',
            'unassigned',
            'na',
            'test',
          ].includes(token),
        )
    )
      throw new Error(`live export brandSlugs carries a placeholder brand: ${slug}`);
    for (const other of brandSlugSet) {
      if (other !== slug && normalizeBrandIdentity(other) === identity)
        throw new Error(
          `normalized brand identity collision in live export brandSlugs: ${other} and ${slug}`,
        );
    }
  }
  if (document.counts.brands !== brandSlugSet.size)
    throw new Error(
      `live export counts.brands ${document.counts.brands} does not match ${brandSlugSet.size} exported brand slugs`,
    );
  for (const model of document.models) {
    if (!brandSlugSet.has(model.brandSlug))
      throw new Error(
        `live export model ${model.brandSlug}/${model.modelSlug} brand is absent from brandSlugs`,
      );
  }
  /* A brand split by case/form (f vs F) would split its models and still
     match the 595/61/3063 totals on paper; normalized brand identity must
     have exactly one literal owner. */
  const brandIdentityOwner = new Map();
  const brandSlugOwner = new Map();
  for (const model of document.models) {
    /* The row must agree with itself: brand «Chevrolet» under slug
       «toyota» hides the held Optra from matching and breaks the brand
       count semantically while every total still adds up. Only a pair
       of known brands can be judged this way — an unknown brand's slug
       spelling is the database's own. */
    const brandKey = knownBrandKey(model.brand);
    const slugKey = knownBrandKey(model.brandSlug);
    if (brandKey && slugKey && brandKey !== slugKey)
      throw new Error(
        `live export brand ${model.brand} contradicts its brandSlug ${model.brandSlug}`,
      );
    const slugOwner = brandSlugOwner.get(model.brandSlug);
    if (slugOwner && slugOwner !== normalizeBrandIdentity(model.brand))
      throw new Error(
        `live export brandSlug ${model.brandSlug} carries two brands: ${slugOwner} and ${model.brand}`,
      );
    brandSlugOwner.set(model.brandSlug, normalizeBrandIdentity(model.brand));
    for (const slugField of ['brandSlug', 'modelSlug']) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(model[slugField] ?? ''))
        throw new Error(
          `live export ${slugField} is not a plain slug: ${model.brandSlug}/${model.modelSlug}`,
        );
    }
    for (const identity of [
      normalizeBrandIdentity(model.brandSlug),
      normalizeBrandIdentity(model.brand),
    ]) {
      if (!identity)
        throw new Error(
          `live export brand has an empty normalized identity: ${model.brandSlug}/${model.modelSlug}`,
        );
      const owner = brandIdentityOwner.get(identity);
      if (owner && owner !== model.brandSlug)
        throw new Error(
          `normalized brand identity collision in live export: ${identity} on ${owner} and ${model.brandSlug}`,
        );
      brandIdentityOwner.set(identity, model.brandSlug);
    }
  }
  const aliasSeen = new Set();
  /* One identity map for both alias fields: «Uno» in name and «uno» in
     nameAr are the same normalized key inside a brand, whichever field
     carries them. The owner records the alias itself so an alias whose two
     fields normalize alike does not collide with itself. */
  const normalizedAliasSeen = new Map();
  const modelIdentityByBrand = new Map();
  const modelIdentityOwner = new Map();
  for (const model of document.models) {
    if (!modelIdentityByBrand.has(model.brandSlug))
      modelIdentityByBrand.set(model.brandSlug, new Set());
    for (const identity of [
      ...identityKeys(model.model, model.brand, model.brandSlug),
      ...identityKeys(model.modelSlug, model.brand, model.brandSlug),
      ...(model.nameAr ? identityKeys(model.nameAr, model.brand, model.brandSlug) : []),
      ...(Array.isArray(model.nameArValues)
        ? model.nameArValues.flatMap((value) => identityKeys(value, model.brand, model.brandSlug))
        : []),
    ]) {
      if (!identity) {
        throw new Error(
          `live export model has an empty normalized identity: ${model.brandSlug}/${model.modelSlug}`,
        );
      }
      const key = `${model.brandSlug}/${identity}`;
      const owner = modelIdentityOwner.get(key);
      if (owner && owner !== model.modelSlug)
        throw new Error(
          `normalized model identity collision in live export: ${key} on ${owner} and ${model.modelSlug}`,
        );
      modelIdentityOwner.set(key, model.modelSlug);
      modelIdentityByBrand.get(model.brandSlug).add(identity);
    }
  }
  for (const model of document.models) {
    for (const alias of model.aliases ?? []) {
      const key = `${model.brandSlug}/${model.modelSlug}/${alias.name ?? ''}/${alias.nameAr ?? ''}/${alias.type ?? ''}/${alias.market ?? ''}`;
      for (const field of ['nameAr', 'market', 'normalizedName', 'normalizedNameAr']) {
        if (alias[field] != null && typeof alias[field] !== 'string')
          throw new Error(`alias ${field} is not text or null in live export: ${key}`);
      }
      if (typeof alias.name !== 'string' || !alias.name.trim())
        throw new Error(`alias name missing or blank in live export: ${key}`);
      if (
        [alias.name, alias.nameAr]
          .filter((value) => typeof value === 'string')
          .some((value) =>
            value
              .trim()
              .toLowerCase()
              .split(/[^\p{L}\p{N}]+/u)
              .some((token) =>
                [
                  'unknown',
                  'missing',
                  'tbd',
                  'tba',
                  'unassigned',
                  'na',
                  'test',
                  'pending',
                  'none',
                  'مجهول',
                  'معروف',
                ].includes(token),
              ),
          )
      )
        throw new Error(`alias placeholder identity in live export: ${key}`);
      if (!['market_name', 'export_name', 'former_name', 'spelling_variant'].includes(alias.type))
        throw new Error(
          `alias type ${JSON.stringify(alias.type)} is not a 0064 alias_type: ${key}`,
        );
      if (
        alias.market != null &&
        (typeof alias.market !== 'string' ||
          !alias.market.trim() ||
          alias.market
            .trim()
            .toLowerCase()
            .split(/[^\p{L}\p{N}]+/u)
            .some((token) =>
              [
                'unknown',
                'missing',
                'tbd',
                'tba',
                'pending',
                'none',
                'unassigned',
                'na',
                'test',
              ].includes(token),
            ))
      )
        throw new Error(`alias market is a placeholder in live export: ${key}`);
      if (!alias.nameAr && alias.normalizedNameAr)
        throw new Error(`alias normalizedNameAr without nameAr in live export: ${key}`);
      /* alias_name_ar can legitimately carry a Latin alternate name, so
         only hollowness is refused here: blank or identity-free
         (tatweel/punctuation only). */
      if (
        alias.nameAr != null &&
        (!alias.nameAr.trim() ||
          identityKeys(alias.nameAr, model.brand, model.brandSlug).length === 0)
      )
        throw new Error(`alias nameAr carries no identity in live export: ${key}`);
      if (aliasSeen.has(key)) throw new Error(`duplicate alias in live export: ${key}`);
      aliasSeen.add(key);
      const normalized = alias.normalizedName;
      if (!normalized || normalized !== normalizeModelAlias(alias.name))
        throw new Error(`alias normalizedName mismatch in live export: ${key}`);
      for (const identity of identityKeys(alias.name, model.brand, model.brandSlug)) {
        const normalizedKey = `${model.brandSlug}/${identity}`;
        const prior = normalizedAliasSeen.get(normalizedKey);
        /* Same normalized name on aliases of the SAME model is one identity,
           whichever field carried it first; order must not change the verdict. */
        if (prior && prior.aliasKey !== key && prior.modelSlug !== model.modelSlug)
          throw new Error(
            `normalized alias collision in live export: ${normalizedKey} on ${prior.modelSlug} and ${model.modelSlug}`,
          );
        if (!prior)
          normalizedAliasSeen.set(normalizedKey, { modelSlug: model.modelSlug, aliasKey: key });
        if (
          modelIdentityByBrand.get(model.brandSlug)?.has(identity) &&
          modelIdentityOwner.get(normalizedKey) !== model.modelSlug
        )
          throw new Error(`alias collides with a model name/slug in live export: ${normalizedKey}`);
      }
      // The Arabic alias name is an identity key too: كورولة and كوروله are
      // the same normalized name, and matching on it would be ambiguous.
      if (alias.nameAr) {
        const normalizedAr = alias.normalizedNameAr;
        if (!normalizedAr || normalizedAr !== normalizeModelAlias(alias.nameAr))
          throw new Error(`alias normalizedNameAr mismatch in live export: ${key}`);
        for (const identity of identityKeys(alias.nameAr, model.brand, model.brandSlug)) {
          const normalizedArKey = `${model.brandSlug}/${identity}`;
          const priorAr = normalizedAliasSeen.get(normalizedArKey);
          /* Same Arabic name on two aliases of the SAME model (different
             markets) is no identity ambiguity: the owner is one model. */
          if (priorAr && priorAr.aliasKey !== key && priorAr.modelSlug !== model.modelSlug)
            throw new Error(
              `normalized Arabic alias collision in live export: ${normalizedArKey} on ${priorAr.modelSlug} and ${model.modelSlug}`,
            );
          if (!priorAr)
            normalizedAliasSeen.set(normalizedArKey, { modelSlug: model.modelSlug, aliasKey: key });
          if (
            modelIdentityByBrand.get(model.brandSlug)?.has(identity) &&
            modelIdentityOwner.get(normalizedArKey) !== model.modelSlug
          )
            throw new Error(
              `Arabic alias collides with a model name/slug in live export: ${normalizedArKey}`,
            );
        }
      }
    }
    /* A database that applied 0064 cannot hold free-text bodyStyle/
       segment: its CHECKs admit only the canonical values (or null).
       A document claiming 0064 with 'banana'/'SUV'/'Compact' is not an
       export of that database. Pre-0064 documents keep free text. */
    const canonical0064 = {
      bodyStyle: new Set([
        'hatchback',
        'sedan',
        'liftback',
        'coupe',
        'convertible',
        'roadster',
        'wagon',
        'suv',
        'mpv',
        'van',
        'pickup',
        'truck',
        'micro_kei',
        'other_documented',
      ]),
      segment: new Set([
        'city',
        'subcompact',
        'compact',
        'midsize',
        'full_size',
        'luxury',
        'sports',
        'supercar',
        'off_road',
        'commercial',
        'other_documented',
      ]),
    };
    const has0064 =
      Array.isArray(document.appliedMigrations) &&
      document.appliedMigrations.some(
        (name) => typeof name === 'string' && name.startsWith('0064_'),
      );
    for (const field of ['bodyStyle', 'segment']) {
      if (model[field] != null && typeof model[field] !== 'string')
        throw new Error(
          `live export ${field} is not text or null for ${model.brandSlug}/${model.modelSlug}`,
        );
      if (has0064 && model[field] != null && !canonical0064[field].has(model[field]))
        throw new Error(
          `live export ${field} '${model[field]}' is impossible under 0064 for ${model.brandSlug}/${model.modelSlug}`,
        );
    }
    if (
      !Number.isInteger(model.unknownYearConfigurations ?? 0) ||
      (model.unknownYearConfigurations ?? 0) < 0 ||
      (model.unknownYearConfigurations ?? 0) > model.configurations ||
      (model.years?.length ?? 0) > model.configurations - (model.unknownYearConfigurations ?? 0) ||
      (model.configurations - (model.unknownYearConfigurations ?? 0) === 0) !==
        ((model.years?.length ?? 0) === 0)
    )
      throw new Error(
        `live export unknown-year count invalid for ${model.brandSlug}/${model.modelSlug}`,
      );
  }
  if (!('aliases' in document.counts))
    throw new Error(
      'live export counts.aliases is required (explicit null when the table is absent)',
    );
  const attachedAliases = document.models.reduce(
    (sum, model) => sum + (model.aliases?.length ?? 0),
    0,
  );
  if (document.counts.aliases === null && attachedAliases > 0) {
    throw new Error(
      `live export aliases count is null but ${attachedAliases} alias(es) are attached to models`,
    );
  }
  if (document.counts.aliases !== null && attachedAliases !== document.counts.aliases) {
    throw new Error(
      `live export aliases count ${document.counts.aliases} does not match ${attachedAliases} alias(es) attached to models; refusing orphan aliases`,
    );
  }
  if (document.aliasesTablePresent !== (document.counts.aliases !== null))
    throw new Error('live export aliasesTablePresent does not match counts.aliases');
  if (document.aliasesStatus !== (document.counts.aliases === null ? 'absent' : 'present'))
    throw new Error('live export aliasesStatus does not match counts.aliases');
  for (const [field, keyOf] of [
    ['modelsByStatus', (model) => model.status],
    ['modelsByBodyStyle', (model) => model.bodyStyle ?? 'not_recorded'],
  ]) {
    if (document.counts[field] === undefined)
      throw new Error(`live export counts.${field} is required; deleting it must not pass`);
    const recomputedMap = new Map();
    for (const model of document.models)
      recomputedMap.set(keyOf(model), (recomputedMap.get(keyOf(model)) ?? 0) + 1);
    const recomputedCounts = Object.fromEntries(recomputedMap);
    const recorded = document.counts[field];
    const keys = new Set([...Object.keys(recomputedCounts), ...Object.keys(recorded ?? {})]);
    for (const key of keys) {
      if (recorded?.[key] !== recomputedCounts[key])
        throw new Error(
          `live export counts.${field}.${key} ${recorded?.[key]} does not match ${recomputedCounts[key]} recomputed from rows`,
        );
    }
  }
  /* Provenance is part of the gate, not decoration: a document with correct
     counts but no source, a fabricated migration list, or aliases without
     0064 behind them is not matching input. Checked after the row-level
     refusals above so those keep their specific errors. */
  if (document.kind !== 'vision-live-models-export' || document.internal !== true)
    throw new Error('live export kind/internal marker missing; refusing an unmarked document');
  if (!document.exportedAt || Number.isNaN(Date.parse(document.exportedAt)))
    throw new Error('live export exportedAt missing or invalid');
  const source = document.source ?? {};
  for (const field of ['label', 'environment']) {
    if (
      typeof source[field] !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$/.test(source[field])
    )
      throw new Error(`live export source.${field} missing or not a short non-secret name`);
  }
  if (typeof source.commit !== 'string' || !/^[0-9a-f]{40}$/.test(source.commit))
    throw new Error('live export source.commit is not a full commit SHA');
  if (!('appliedMigrations' in document) || !('migrationHead' in document))
    throw new Error(
      'live export appliedMigrations/migrationHead are required (explicit null when no migration record); deleting the provenance must not pass',
    );
  const applied = document.appliedMigrations;
  if (applied !== null) {
    if (
      !Array.isArray(applied) ||
      applied.length === 0 ||
      applied.some(
        (name) => typeof name !== 'string' || !/^\d{4}_[a-z0-9]+(?:[._][a-z0-9]+)*$/.test(name),
      ) ||
      applied.some((name, i) => i > 0 && name <= applied[i - 1])
    )
      throw new Error('live export appliedMigrations is not a sorted unique migration list');
  }
  const expectedHead = Array.isArray(applied) && applied.length ? applied.at(-1) : null;
  if ((document.migrationHead ?? null) !== expectedHead)
    throw new Error(
      `live export migrationHead ${document.migrationHead} does not match appliedMigrations head ${expectedHead}`,
    );
  if (
    document.counts.aliases !== null &&
    !(Array.isArray(applied) && applied.some((name) => name.startsWith('0064_')))
  )
    throw new Error(
      'live export carries aliases but appliedMigrations is absent or has no 0064 migration',
    );
  if (
    document.counts.aliases === null &&
    Array.isArray(applied) &&
    applied.some((name) => name.startsWith('0064_'))
  )
    throw new Error(
      'live export says aliases are absent but appliedMigrations includes 0064; schema and migration record disagree',
    );
  if (typeof document.aliasesReport !== 'string' || !document.aliasesReport.trim())
    throw new Error('live export aliasesReport missing');
  /* The report line is printed to the operator as fact; it must agree with
     the document it describes instead of claiming the table was absent
     while aliases ride along (or the reverse). */
  const expectedReport =
    document.counts.aliases === null
      ? 'model_aliases table absent (0064 not applied); aliases were not exported and must not be treated as empty'
      : `model_aliases table present; ${document.counts.aliases} active alias(es) exported`;
  if (document.aliasesReport !== expectedReport)
    throw new Error('live export aliasesReport contradicts counts.aliases');
  if (Date.parse(document.exportedAt) > Date.now() + 5 * 60 * 1000)
    throw new Error('live export exportedAt is in the future');
  const countingModes = [
    'legacy_generations_all',
    'direct_years_all',
    'legacy_generations_active',
    'direct_years_active',
  ];
  if (!countingModes.includes(document.countingMode))
    throw new Error(`live export countingMode ${document.countingMode} is not a known chain`);
  if (
    typeof source.databaseFingerprint !== 'string' ||
    !/^[0-9a-f]{64}$/.test(source.databaseFingerprint)
  )
    throw new Error(
      'live export source.databaseFingerprint missing; the document is not bound to a database instance',
    );
  /* No migration record proves nothing about the chain that counted:
     only the legacy chain with absent aliases may ride on it, and a
     document claiming production without the record is refused. */
  if (
    applied === null &&
    (document.countingMode !== 'legacy_generations_all' ||
      String(source.environment ?? '')
        .trim()
        .toLowerCase()
        .split(/[^a-z]+/)
        .some((token) => token.startsWith('prod')))
  )
    throw new Error(
      'live export appliedMigrations is absent but countingMode/environment claim more than the legacy chain proves',
    );
  if (Array.isArray(applied)) {
    const has = (prefix) => applied.some((name) => name.startsWith(prefix));
    if (has('0057_') && !document.countingMode.endsWith('_active'))
      throw new Error(
        'live export appliedMigrations includes 0057 but countingMode is not active-only; ' +
          'retired configurations may be inside the total',
      );
    if (has('0053_') && !document.countingMode.startsWith('direct_years'))
      throw new Error(
        'live export appliedMigrations includes 0053 but countingMode is not direct-years; ' +
          'model years may be misattributed through generations',
      );
    /* A gapped list does not repeal the chain: a database whose head is
       0064 necessarily passed 0053/0057, so a legacy/all counting mode
       beside that head counted retired configurations and misattributed
       years however the totals read. The head, not the entries a
       fabricated list chose to keep, decides — in both directions. */
    const head = Math.max(...applied.map((name) => Number.parseInt(name, 10) || 0));
    if (head < 57 && document.countingMode.endsWith('_active'))
      throw new Error('live export countingMode claims active-only without 0057 applied');
    if (head < 53 && document.countingMode.startsWith('direct_years'))
      throw new Error('live export countingMode claims direct-years without 0053 applied');
    if (head >= 57 && !document.countingMode.endsWith('_active'))
      throw new Error(
        'live export migration head is at or past 0057 but countingMode is not active-only; ' +
          'retired configurations may be inside the total',
      );
    if (head >= 53 && !document.countingMode.startsWith('direct_years'))
      throw new Error(
        'live export migration head is at or past 0053 but countingMode is not direct-years; ' +
          'model years may be misattributed through generations',
      );
    if (head >= 64 && document.counts.aliases === null)
      throw new Error(
        'live export migration head is at or past 0064 but aliases are absent; ' +
          'schema and migration record disagree',
      );
  }
  if (
    expected.brandsWithModels !== undefined &&
    document.counts.brandsWithModels !== expected.brandsWithModels
  )
    throw new Error(
      `live export brands-with-models count ${document.counts.brandsWithModels} ` +
        `does not match expected ${expected.brandsWithModels}`,
    );
  for (const [field, label] of [
    ['models', 'models'],
    ['brands', 'brands'],
    ['configurations', 'configurations'],
  ]) {
    if (expected[field] !== undefined && document.counts[field] !== expected[field]) {
      throw new Error(
        `live export ${label} count ${document.counts[field]} does not match expected ${expected[field]}`,
      );
    }
  }
  return document;
}

/**
 * Read the export through an already-connected pg client, in a read-only
 * transaction with a statement timeout. The caller owns connecting (and the
 * credential); this function never sees or logs a connection string.
 */
export function parseLiveModelsExportArgs(args) {
  const valueFlags = new Map([
    ['--out', 'out'],
    ['--expect-models', 'models'],
    ['--expect-brands', 'brands'],
    ['--expect-brands-with-models', 'brandsWithModels'],
    ['--expect-configurations', 'configurations'],
    ['--source-label', 'sourceLabel'],
    ['--environment', 'environment'],
    ['--commit', 'commit'],
  ]);
  const parsed = { force: false, expected: {} };
  const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (seen.has(arg)) throw new Error(`duplicate option ${arg}; refusing to guess`);
    seen.add(arg);
    if (arg === '--force') {
      parsed.force = true;
      continue;
    }
    const field = valueFlags.get(arg);
    if (!field) throw new Error(`unknown option ${arg}; refusing to guess`);
    const value = args[++i];
    if (value === undefined || value.startsWith('--')) throw new Error(`${arg} needs a value`);
    if (['models', 'brands', 'brandsWithModels', 'configurations'].includes(field)) {
      const number = /^[0-9]+$/.test(value) ? Number(value) : NaN;
      if (!Number.isSafeInteger(number) || number < 0)
        throw new Error(`${arg} needs a whole number, 0 or more`);
      parsed.expected[field] = number;
    } else {
      if (!value.trim()) throw new Error(`${arg} needs a non-empty value`);
      parsed[field] = value.trim();
    }
  }
  for (const field of ['models', 'brands', 'brandsWithModels', 'configurations']) {
    if (parsed.expected[field] === undefined) {
      throw new Error(
        `--expect-${field.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)} is required; ` +
          'refusing an export without its hard count check (empty brands must not inflate the brand count)',
      );
    }
  }
  if (!parsed.out) throw new Error('--out is required');
  // The export is internal matching input. Its only sanctioned home is the
  // gitignored data/internal/ directory; anywhere else (public/, repo root,
  // a tracked path) risks committing or publishing the live catalogue list.
  /* A backslash path passes a normalised check but the CLI joins the raw
     value, landing one literal-named file in the repo root where it is
     trackable. Reject it outright instead of normalising for the check. */
  if (parsed.out.includes('\\'))
    throw new Error('--out must use forward slashes (data/internal/<file>.json)');
  const normalisedOut = parsed.out;
  // Exactly data/internal/<file>.json, relative to the repository root (the CLI
  // resolves it there and refuses symlinked parents). Any prefix — apps/web/public/,
  // an absolute path, a home directory — would put the internal list somewhere
  // publishable, and the unanchored gitignore would hide the evidence.
  if (!/^(?:\.\/)?data\/internal\/[^/]+\.json$/.test(normalisedOut)) {
    throw new Error(
      '--out must be a .json file under data/internal/ (the gitignored internal-export ' +
        'directory); refusing to write the internal export anywhere publishable or trackable',
    );
  }
  if (!parsed.sourceLabel) throw new Error('--source-label is required (a non-secret source name)');
  if (!parsed.environment) throw new Error('--environment is required (for example production)');
  if (!parsed.commit) throw new Error('--commit is required (the full deployed commit SHA)');
  if (!/^[0-9a-f]{40}$/.test(parsed.commit))
    throw new Error('--commit must be a full 40-character lowercase commit SHA');
  // Metadata is written verbatim into the export, so it is a short plain name,
  // never a pasted credential or connection string.
  for (const [field, flag] of [
    ['sourceLabel', '--source-label'],
    ['environment', '--environment'],
    ['commit', '--commit'],
  ]) {
    const value = parsed[field];
    if (value === undefined) continue;
    if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$/.test(value) || value.includes('://')) {
      throw new Error(
        `${flag} must be a short non-secret name (letters, digits, . _ / -, max 64 chars)`,
      );
    }
  }
  return parsed;
}

export async function readLiveModelsExport(client, exportedAt, metadata = {}) {
  /* A caller's already-open transaction (even read-only, with no XID yet)
     would be settled by this function's COMMIT/ROLLBACK. A savepoint probe
     distinguishes it without touching it: outside a transaction SAVEPOINT
     fails 25P01; inside one it succeeds and is rolled back/released before
     refusing. */
  const probe = `vision_export_probe_${Math.random().toString(16).slice(2, 10)}`;
  try {
    await client.query(`SAVEPOINT ${probe}`);
  } catch (error) {
    if (error?.code !== '25P01') throw error;
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    return readLiveModelsExportInOwnTransaction(client, exportedAt, metadata);
  }
  await client.query(`ROLLBACK TO SAVEPOINT ${probe}`);
  await client.query(`RELEASE SAVEPOINT ${probe}`);
  throw new Error(
    'live export requires its own transaction; refusing to settle a caller transaction',
  );
}

async function readLiveModelsExportInOwnTransaction(client, exportedAt, metadata) {
  /* The savepoint probe proved this transaction is ours. Verify read-only
     actually took effect before reading; if it did not, roll back only the
     transaction this function began. */
  let readOnly;
  try {
    readOnly = await client.query("SELECT current_setting('transaction_read_only') AS read_only");
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
  if (readOnly.rows[0]?.read_only !== 'on') {
    await client.query('ROLLBACK').catch(() => {});
    throw new Error(
      'live export requires its own read-only transaction; refusing to read inside a writable one',
    );
  }
  try {
    await client.query("SET LOCAL statement_timeout = '60s'");
    await client.query('SET LOCAL search_path = pg_catalog, public');
    const directYears = await client.query(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'production_years'
            AND column_name = 'model_id'
       ) AS present`,
    );
    if (directYears.rows[0]?.present) {
      /* 0053 added production_years.model_id with no constraint tying it to
         the generation's model, while catalogue search prefers the
         generation. A conflict would attribute years/configurations to the
         wrong model while totals still match, so refuse explicitly. */
      const conflicts = await client.query(
        `SELECT count(*)::int AS conflicts
           FROM public.production_years py
           JOIN public.generations g ON g.id = py.generation_id
          WHERE py.model_id IS NOT NULL AND g.model_id IS DISTINCT FROM py.model_id`,
      );
      if (conflicts.rows[0]?.conflicts > 0)
        throw new Error(
          `${conflicts.rows[0].conflicts} production_years rows name a model that ` +
            'disagrees with their generation; refusing to export misattributed years/configurations',
        );
      /* A year row the direct chain cannot reach — model_id never backfilled
         (generation set) or naming no model at all — would vanish from the
         export while 595/61/3063 still match. Refuse instead of silently
         dropping a model year from matching input. */
      const unreachable = await client.query(
        `SELECT count(*)::int AS unreachable
           FROM public.production_years py
          WHERE py.model_id IS NULL`,
      );
      if (unreachable.rows[0]?.unreachable > 0)
        throw new Error(
          `${unreachable.rows[0].unreachable} production_years rows have no model_id; ` +
            'refusing an export that would silently drop their years/configurations',
        );
    }
    const lifecycle = await client.query(
      `SELECT count(*)::int AS present FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name = 'lifecycle'
          AND table_name IN ('trims', 'vehicle_configurations')`,
    );
    /* One lifecycle column without the other is schema drift, not a
       pre-0057 database: falling back to counting every row would let
       retired configurations back into the total silently. */
    if (lifecycle.rows[0]?.present === 1)
      throw new Error(
        'only one of trims/vehicle_configurations carries lifecycle; ' +
          'refusing to count configurations under a drifted schema',
      );
    const activeOnly = lifecycle.rows[0]?.present === 2;
    const migrationsPresent = await client.query(
      `SELECT to_regclass('public.pgmigrations') IS NOT NULL AS present`,
    );
    const appliedMigrations = migrationsPresent.rows[0]?.present
      ? (await client.query('SELECT name FROM public.pgmigrations ORDER BY name')).rows.map(
          (r) => r.name,
        )
      : null;
    const migrationHead = appliedMigrations?.at(-1) ?? null;
    /* The migration record and the schema must agree about which chain
       counts: 0057 recorded without lifecycle columns (or 0053 without
       production_years.model_id) is drift, and the fallback chain would
       count retired rows or misattribute years while totals still match. */
    if (appliedMigrations?.some((name) => name.startsWith('0057_')) && !activeOnly)
      throw new Error(
        'appliedMigrations includes 0057 but lifecycle columns are missing; refusing to count',
      );
    if (
      appliedMigrations?.some((name) => name.startsWith('0053_')) &&
      !directYears.rows[0]?.present
    )
      throw new Error(
        'appliedMigrations includes 0053 but production_years.model_id is missing; refusing to count',
      );
    const countingMode = `${directYears.rows[0]?.present ? 'direct_years' : 'legacy_generations'}_${activeOnly ? 'active' : 'all'}`;
    const models = await client.query(
      directYears.rows[0]?.present
        ? activeOnly
          ? LIVE_MODELS_DIRECT_YEARS_ACTIVE_QUERY
          : LIVE_MODELS_DIRECT_YEARS_QUERY
        : activeOnly
          ? LIVE_MODELS_ACTIVE_QUERY
          : LIVE_MODELS_QUERY,
    );
    const brands = await client.query('SELECT slug FROM public.brands ORDER BY slug');
    const dbIdentity = await client.query(
      `SELECT current_database() AS db,
              current_setting('server_version_num') AS version,
              (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) AS system_id`,
    );
    const databaseFingerprint = createHash('sha256')
      .update(
        `${dbIdentity.rows[0]?.system_id ?? ''}/${dbIdentity.rows[0]?.db ?? ''}/${dbIdentity.rows[0]?.version ?? ''}`,
      )
      .digest('hex');
    const aliasesPresent = await client.query(
      `SELECT to_regclass('public.model_aliases') IS NOT NULL AS present`,
    );
    const aliases = aliasesPresent.rows[0]?.present
      ? (await client.query(LIVE_ALIASES_QUERY)).rows
      : null;
    await client.query('COMMIT');
    return buildLiveModelsExport(models.rows, aliases, exportedAt, {
      brandSlugs: brands.rows.map((row) => row.slug),
      migrationHead,
      appliedMigrations,
      countingMode,
      sourceLabel: metadata.sourceLabel,
      environment: metadata.environment,
      commit: metadata.commit,
      databaseFingerprint,
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}
