/**
 * Candidate-pool ordering for the 2000 distinct-model goal (owner decision
 * via the reviewer, 2026-12-31).
 *
 * The pool holds 1682 candidates against a need of 1405 new distinct models
 * above the live 595. The decision: a documented `not_published_by_source`
 * resolution after a specific official check completes spec filling for that
 * field, no new batches are created for full-dimensions strictness, and the
 * pool is ordered officially-complete first and impossible last with a
 * documented resolution. Nothing is invented: this module only orders
 * candidates the reviewer already matched and resolved; it creates no
 * candidate, value or batch. A new batch is sized only when the pool itself
 * falls short of the need, and then exactly to the shortfall.
 *
 * A candidate carries its dimensions resolution in the shape of the
 * `car_spec_dimensions_resolution` view (migration 0067):
 *   { dimensionFields, valueFields, notPublishedFields,
 *     notApplicableFields, derivedFields, unresolvedFields }
 * `notPublishedFields` there counts only fully documented unpublished
 * records, so an undocumented absence stays unresolved here too.
 *
 * Tiers, first to last:
 *   0 officially_complete   every dimension field value-verified
 *   1 resolution_complete   no unresolved dimension field; documented
 *                           unpublished / not-applicable / derived fields
 *                           complete the filling under the criterion
 *   2 partial               unresolved dimension fields remain
 *   3 impossible_documented officially complete dimensions are unattainable
 *                           and that is documented (reason + evidence);
 *                           last, never silently dropped or promoted
 *
 * An impossible candidate without its documented resolution is refused:
 * placing it would invent the very documentation the decision requires.
 */

import {
  foldBrandAlias,
  foldHomoglyphs,
  stripModelIdentityTokens,
  gluedBrandRest,
  isPendingBareModel,
  isPendingModel,
  isPendingModelAr,
  knownBrandKey,
  stripBrandPrefixTokens,
} from './pending-models.mjs';

export const POOL_NEED_2000 = 1405;

/* Every alternate identity spelling a candidate may carry. A held model
   arriving as {brand:'Toyota', brandAr:'شيفروليه', name:'Optra'} or
   {brand:'Chevrolet', name:'Lacetti', alsoKnownAs:'Optra'} is the held
   model by its other field; checking only brandSlug/model let it count
   toward the need. One list, used by the hold, the conflict check and
   the collision set alike. */
const ALT_BRAND_FIELDS = [
  'brandSlug',
  'brand_slug',
  'brandName',
  'brand_name',
  'brandAr',
  'brand_ar',
  'make',
  'makeSlug',
  'make_slug',
  'manufacturer',
  'manufacturerSlug',
  'manufacturer_slug',
  'marque',
];
const ALT_NAME_FIELDS = [
  'model',
  'modelName',
  'model_name',
  'modelAr',
  'model_ar',
  'alias',
  'alsoKnownAs',
  'also_known_as',
  'formerName',
  'former_name',
  'marketName',
  'market_name',
  'nameEn',
  'name_en',
];
const altBrandValuesOf = (obj) => ALT_BRAND_FIELDS.map((field) => obj?.[field]);
const altNameValuesOf = (obj) => ALT_NAME_FIELDS.map((field) => obj?.[field]);

/* The 0067 dimensions view resolves exactly these 8 fields. A candidate
   claiming any other total (1/1 «complete») would invent officially_complete
   and hide a real shortfall, so the total is not caller-chosen. */
export const DIMENSION_FIELDS_0067 = 8;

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
  'group',
  'holdings',
  'inc',
  'ltd',
  'llc',
  'gmbh',
  'trucks',
  'sa',
  'ag',
  'bv',
]);

const COUNT_FIELDS = [
  'dimensionFields',
  'valueFields',
  'notPublishedFields',
  'notApplicableFields',
  'derivedFields',
  'unresolvedFields',
];

function validateImpossible(doc, label = 'candidate') {
  if (
    !doc ||
    typeof doc !== 'object' ||
    Array.isArray(doc) ||
    typeof doc.reason !== 'string' ||
    !doc.reason.trim() ||
    typeof doc.evidence !== 'string' ||
    !doc.evidence.trim()
  ) {
    throw new Error(
      `${label}: impossible candidates need a documented resolution (reason and evidence)`,
    );
  }
}

function validateCandidate(candidate, index) {
  const label = candidate?.name ?? candidate?.id ?? `candidate ${index}`;
  for (const field of ['name', 'brand', 'slug', 'nameAr', 'name_ar', 'modelSlug', 'model_slug']) {
    const value = candidate?.[field];
    if (value != null && (typeof value !== 'string' || !value.trim())) {
      throw new Error(`candidate ${index}: ${field} must be non-empty text when present`);
    }
  }
  /* A placeholder identity is not a model: counting «Unknown Unknown»
     would shrink the shortfall on paper. */
  const placeholder = (value) =>
    String(value ?? '')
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
  if (
    placeholder(candidate?.brand) ||
    placeholder(candidate?.name) ||
    placeholder(candidate?.nameAr) ||
    placeholder(candidate?.name_ar)
  ) {
    throw new Error(`candidate ${index}: placeholder brand/name is not a distinct model`);
  }
  for (const field of ['id', 'modelId', 'model_id']) {
    const value = candidate?.[field];
    if (value != null && typeof value !== 'string' && typeof value !== 'number') {
      throw new Error(`candidate ${index}: ${field} must be text when present`);
    }
  }
  const r = candidate?.dimensions;
  if (!r || typeof r !== 'object') {
    throw new Error(`${label}: dimensions resolution is required`);
  }
  for (const field of COUNT_FIELDS) {
    if (!Number.isInteger(r[field]) || r[field] < 0) {
      throw new Error(`${label}: dimensions.${field} must be a non-negative integer`);
    }
  }
  if (r.dimensionFields !== DIMENSION_FIELDS_0067) {
    throw new Error(
      `${label}: dimensions.dimensionFields must be ${DIMENSION_FIELDS_0067} (the 0067 view), got ${r.dimensionFields}`,
    );
  }
  const accounted =
    r.valueFields +
    r.notPublishedFields +
    r.notApplicableFields +
    r.derivedFields +
    r.unresolvedFields;
  if (accounted !== r.dimensionFields) {
    throw new Error(
      `${label}: dimension counts account for ${accounted} of ${r.dimensionFields} fields`,
    );
  }
  if (candidate.impossible) validateImpossible(candidate.impossible, label);
  return label;
}

function normalizeCandidateIdentity(value) {
  return foldHomoglyphs(value)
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

function normalizeCandidateTokens(value) {
  return foldHomoglyphs(value)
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
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/* Strip a separately-carried brand only at a word boundary: "Toyota
   Corolla" / "toyota-corolla" -> "corolla", but MG's model "MG5" keeps
   its name instead of collapsing onto a model literally named "5". */
function stripBrandPrefix(value, brandValue) {
  /* Every brand spelling strips, not only the literal one: «Chevy
     Cruze» under Chevrolet and «شيفروليه Cruze» are Cruze, so neither
     duplicates the branded spelling nor escapes the pending hold. */
  const stripped = stripModelIdentityTokens(
    stripBrandPrefixTokens(normalizeCandidateTokens(value), brandValue, normalizeCandidateTokens),
  ).join('');
  /* Glued spelling («ChevroletCruze», «شيفروليهكورولا») is the same model
     as the spaced one, as in manufacturer/export/lookup identity. */
  return gluedBrandRest(stripped, brandValue) || stripped;
}

export function candidateTier(candidate) {
  const r = candidate.dimensions;
  if (candidate.impossible) {
    validateImpossible(candidate.impossible);
    return 3;
  }
  if (r.valueFields === r.dimensionFields) return 0;
  if (r.unresolvedFields === 0) return 1;
  return 2;
}

export const TIER_NAMES = [
  'officially_complete',
  'resolution_complete',
  'partial',
  'impossible_documented',
];

/**
 * Order the pool and split it at the need. Returns the ordered candidates
 * (each annotated with its tier), the selected first `need`, the deferred
 * remainder, and the shortfall a new batch would have to cover exactly —
 * zero while the pool covers the need, so no batch 184 is created for
 * dimensions strictness or anything else.
 */
export function orderCandidatePool(candidates, need = POOL_NEED_2000) {
  if (!Array.isArray(candidates)) throw new Error('candidates must be an array');
  if (!Number.isInteger(need) || need < 0) {
    throw new Error('need must be a non-negative integer');
  }
  const ids = new Set();
  const identities = new Set();
  const bareOwners = new Map();
  const annotated = candidates.map((candidate, index) => {
    validateCandidate(candidate, index);
    /* Alternate identity fields must not shadow the held ten or a second
       brand: {brand:'Toyota', brandSlug:'chevrolet', name:'Optra'} and
       {brand:'Chevrolet', name:'Lacetti', model:'Optra'} are held. */
    for (const altBrand of altBrandValuesOf(candidate)) {
      if (altBrand == null || String(altBrand).trim() === '') continue;
      if (typeof altBrand !== 'string')
        throw new Error(`candidate ${index}: alternate brand identity must be a name`);
      if (isPendingModel(altBrand, candidate.name))
        throw new Error(`candidate ${index}: pending model held from the pool`);
      const altKey = knownBrandKey(altBrand);
      const mainKey = knownBrandKey(candidate.brand);
      if (altKey && mainKey && altKey !== mainKey)
        throw new Error(`candidate ${index}: conflicting brand identity fields`);
    }
    for (const altName of altNameValuesOf(candidate)) {
      if (altName == null || String(altName).trim() === '') continue;
      if (typeof altName !== 'string')
        throw new Error(`candidate ${index}: alternate model identity must be a name`);
      if (isPendingModel(candidate.brand, altName))
        throw new Error(`candidate ${index}: pending model held from the pool`);
      /* The held pair can hide split across alternate fields:
         {brand:'Toyota', name:'Corolla', brandName:'Chevrolet',
         modelName:'Optra'} pairs neither field with the main identity. */
      for (const altBrand of altBrandValuesOf(candidate)) {
        if (typeof altBrand === 'string' && altBrand.trim() && isPendingModel(altBrand, altName))
          throw new Error(`candidate ${index}: pending model held from the pool`);
      }
    }
    /* An opaque id is not model identity: two rows for Toyota Corolla with
       different ids are still one distinct model and must not inflate the
       pool or suppress a genuinely needed batch. Identity is brand + name
       when the brand is carried separately, otherwise the full name (which
       is how the matched pool names candidates); id uniqueness is checked
       separately. Same model name under different brands stays distinct. */
    const name = normalizeCandidateIdentity(candidate.name);
    /* «Toyota Motor» is Toyota: corporate suffixes are not a second brand
       whose duplicate hides a shortfall. */
    const brandTokens = normalizeCandidateTokens(candidate.brand).filter(
      (token) => !CORPORATE_SUFFIXES.has(token),
    );
    const brand =
      knownBrandKey(candidate.brand) ||
      foldBrandAlias(brandTokens.join('') || normalizeCandidateIdentity(candidate.brand));
    /* "Toyota Corolla" with no separate brand and brand Toyota + name
       Corolla are one model; register both spellings of the identity. */
    const namePart = stripBrandPrefix(candidate.name, brandTokens.join(' ') || candidate.brand);
    const identity = name ? `${brand}/${namePart}` : '';
    /* A brandless full name ("Toyota Corolla") must collide with the
       branded spelling, but concatenating brand+model also collapses
       different splits (Land Rover + Defender vs Land + Rover Defender).
       Register every token split of a brandless name instead of one
       boundary-free concatenation. */
    const splitIdentities = (value) => {
      const tokens = normalizeCandidateTokens(value);
      const keys = [normalizeCandidateIdentity(value)];
      for (let i = 1; i < tokens.length; i++) {
        keys.push(
          `${knownBrandKey(tokens.slice(0, i).join(' ')) || foldBrandAlias(tokens.slice(0, i).join(''))}/${stripModelIdentityTokens(tokens.slice(i)).join('')}`,
        );
        /* «Toyota Motor Corolla» brandless is Toyota + Corolla: the legal
           suffix inside the brand part is not a second brand either. */
        const brandPart = tokens.slice(0, i).filter((token) => !CORPORATE_SUFFIXES.has(token));
        if (brandPart.length && brandPart.length < i)
          keys.push(
            `${knownBrandKey(brandPart.join(' ')) || foldBrandAlias(brandPart.join(''))}/${stripModelIdentityTokens(tokens.slice(i)).join('')}`,
          );
      }
      return keys;
    };
    const id = String(candidate.id ?? '').trim();
    /* An id alone is not a model: without a name there is nothing to match
       against the live 595, and two id-only rows for one model would count
       twice and hide a real shortfall. */
    if (!identity)
      throw new Error(`candidate ${index}: a model name is required, an id is not identity`);
    /* Every identity field the candidate carries joins the collision set:
       an alias of another candidate, the same slug, or the same modelId is
       the same distinct model however it is spelled. */
    if (candidate.aliases != null && !Array.isArray(candidate.aliases))
      throw new Error(`candidate ${index}: aliases must be an array when present`);
    const aliasNames = (candidate.aliases ?? []).flatMap((alias) => {
      const values =
        typeof alias === 'string'
          ? [alias]
          : alias && typeof alias === 'object' && !Array.isArray(alias)
            ? [
                alias.name,
                alias.nameAr,
                alias.name_ar,
                alias.alias_name,
                alias.alias_name_ar,
                /* An alias slug declares the same identity as its name:
                   {name:'Foo', slug:'camry'} beside Toyota Camry is one
                   model, not a second pool entry. */
                alias.slug,
                alias.alias_slug,
              ].filter((value) => value != null)
            : [];
      if (
        values.length === 0 ||
        values.some((value) => typeof value !== 'string' || !normalizeCandidateIdentity(value))
      ) {
        throw new Error(`candidate ${index}: every alias must carry a known non-empty name`);
      }
      /* Alias identity is brand-scoped: the same alias under two brands
         is two models. A brandless alias registers its token splits, which
         is how it can still collide with a branded full name. */
      /* An alias that declares its own brand registers under THAT brand:
         {name:'Civic', brand:'Honda'} under a Toyota candidate is Honda's
         Civic identity, not a Toyota alias, and must collide with it. */
      /* Every declared brand spelling registers: {brand:'Toyota',
         brandSlug:'chevrolet', name:'Optra'} must not shadow the held
         Chevrolet identity behind the first field. */
      const aliasBrandRaws =
        alias && typeof alias === 'object' && !Array.isArray(alias)
          ? [alias.brand, ...altBrandValuesOf(alias)].filter((value) => value != null)
          : [];
      const aliasBrands = aliasBrandRaws.map((aliasBrandRaw) => {
        if (typeof aliasBrandRaw !== 'string' || aliasBrandRaw.trim() === '')
          throw new Error(`candidate ${index}: alias brand must be a non-empty name`);
        const key =
          knownBrandKey(aliasBrandRaw) ||
          foldBrandAlias(
            normalizeCandidateTokens(aliasBrandRaw)
              .filter((token) => !CORPORATE_SUFFIXES.has(token))
              .join('') || normalizeCandidateIdentity(aliasBrandRaw),
          );
        if (!key) throw new Error(`candidate ${index}: alias brand must be a non-empty name`);
        return { raw: aliasBrandRaw, key };
      });
      return values.flatMap((value) =>
        aliasBrands.length
          ? aliasBrands.map(({ raw, key }) => `${key}/${stripBrandPrefix(value, raw)}`)
          : brand
            ? [`${brand}/${stripBrandPrefix(value, candidate.brand)}`]
            : splitIdentities(value),
      );
    });
    const aliasBareNames = (candidate.aliases ?? []).flatMap((alias) => {
      const values =
        typeof alias === 'string'
          ? [alias]
          : [
              alias.name,
              alias.nameAr,
              alias.name_ar,
              alias.alias_name,
              alias.alias_name_ar,
              ...altNameValuesOf(alias),
              alias.slug,
              alias.alias_slug,
            ].filter((value) => value != null);
      return values.map((value) =>
        brand ? stripBrandPrefix(value, candidate.brand) : normalizeCandidateIdentity(value),
      );
    });
    const slugIdentity = normalizeCandidateIdentity(candidate.slug);
    const slugPart = stripBrandPrefix(candidate.slug, candidate.brand);
    /* Both slug spellings register: modelSlug:'lacetti' must not shadow
       model_slug:'optra' in identity or in the pending hold below. */
    const modelSlugValues = [candidate.modelSlug, candidate.model_slug].filter(
      (value) => value != null && String(value).trim() !== '',
    );
    const modelSlugIdentities = modelSlugValues.map((value) => normalizeCandidateIdentity(value));
    const modelSlugParts = modelSlugValues.map((value) => stripBrandPrefix(value, candidate.brand));
    /* The Arabic name is identity too: Toyota Corolla carrying
       nameAr «كورولا» and Toyota «كورولا» are one model. */
    /* Both Arabic-name spellings register: name_ar «أوبترا» must not
       shadow behind an empty nameAr in identity or the pending hold. */
    const nameArValues = [candidate.nameAr, candidate.name_ar].filter(
      (value) => value != null && String(value).trim() !== '',
    );
    const nameArParts = nameArValues.map((value) => stripBrandPrefix(value, candidate.brand));
    const nameArPart = nameArParts[0] ?? '';
    /* UUID case is spelling: the same modelId upper- and lower-case is one
       model, never two pool entries. Both spellings of the field register;
       carrying two different values is a contradiction, not a choice. */
    const modelIds = [candidate.modelId, candidate.model_id]
      .filter((value) => value != null && String(value).trim() !== '')
      .map((value) => String(value).trim().toLowerCase());
    if (new Set(modelIds).size > 1)
      throw new Error(`candidate ${index}: modelId and model_id disagree`);
    const modelId = modelIds[0] ?? '';
    const keys = [identity, ...(brand ? [] : splitIdentities(candidate.name)), ...aliasNames];
    for (const part of nameArParts) if (part) keys.push(brand ? `${brand}/${part}` : part);
    if (slugIdentity) {
      keys.push(
        brand ? `slug:${brand}/${slugIdentity}` : `slug:${slugIdentity}`,
        ...(brand ? [`${brand}/${slugPart}`] : splitIdentities(candidate.slug)),
      );
    }
    modelSlugValues.forEach((value, slugIndex) => {
      if (!modelSlugIdentities[slugIndex]) return;
      keys.push(
        brand
          ? `slug:${brand}/${modelSlugIdentities[slugIndex]}`
          : `slug:${modelSlugIdentities[slugIndex]}`,
        ...(brand ? [`${brand}/${modelSlugParts[slugIndex]}`] : splitIdentities(value)),
      );
    });
    /* Alternate identity fields join the collision set, not only the
       pending/conflict checks above: {brand:'Toyota', name:'Camry',
       model:'Corolla'} beside Toyota Corolla, and {brand:'Fixture',
       make:'Toyota', name:'Corolla'} beside it, are the same distinct
       model and must not inflate the pool. */
    const altBrandValues = altBrandValuesOf(candidate).filter(
      (value) => value != null && String(value).trim() !== '',
    );
    const altNameValues = altNameValuesOf(candidate).filter(
      (value) => value != null && String(value).trim() !== '',
    );
    const altBareParts = [];
    for (const altBrand of altBrandValues) {
      const altKey =
        knownBrandKey(altBrand) ||
        foldBrandAlias(
          normalizeCandidateTokens(altBrand)
            .filter((token) => !CORPORATE_SUFFIXES.has(token))
            .join('') || normalizeCandidateIdentity(altBrand),
        );
      if (altKey) keys.push(`${altKey}/${stripBrandPrefix(candidate.name, altBrand)}`);
      for (const altName of altNameValues)
        if (altKey) keys.push(`${altKey}/${stripBrandPrefix(altName, altBrand)}`);
    }
    for (const altName of altNameValues) {
      const part = stripBrandPrefix(altName, candidate.brand);
      if (part) altBareParts.push(part);
      if (brand) keys.push(`${brand}/${part}`);
      else keys.push(...splitIdentities(altName));
    }
    const bareKeys = [
      ...new Set(
        [
          namePart,
          ...nameArParts,
          ...aliasBareNames,
          slugPart,
          ...modelSlugParts,
          ...altBareParts,
        ].filter(Boolean),
      ),
    ];
    /* A brandless one-word candidate («Corolla») is the same pool identity
       as Toyota + Corolla, however it arrives (name, alias or slug). The
       same bare name under two explicit brands (Renault/Dacia Duster)
       remains two models, so bare owners are tracked by brand. */
    /* The pending ten are held from import until the live-595 export
       resolves them, so they cannot be selected here or counted toward
       covering the need: a pool that only reaches the need by counting a
       held model hides a real shortfall. Every identity spelling the
       candidate carries (brand+name, full name, slug, aliases) is checked. */
    const pendingPairs = [];
    const addPendingPair = (brandValue, modelValue, trimValue) => {
      if (modelValue == null || String(modelValue).trim() === '') return;
      if (brandValue != null && String(brandValue).trim() !== '') {
        pendingPairs.push([brandValue, modelValue, trimValue]);
        return;
      }
      const tokens = normalizeCandidateTokens(modelValue);
      for (let i = 1; i < tokens.length; i++)
        pendingPairs.push([tokens.slice(0, i).join(' '), tokens.slice(i).join(' '), trimValue]);
    };
    addPendingPair(candidate.brand, candidate.name, candidate.trim);
    /* nameAr can carry the full held name under another brand
       («شيفروليه أوبترا» on a Toyota Corolla); the Arabic-only check is
       brand-paired and would miss the field-boundary spelling. */
    for (const value of nameArValues) addPendingPair(candidate.brand, value, candidate.trim);
    addPendingPair(candidate.brand, candidate.slug, candidate.trim);
    for (const value of modelSlugValues) addPendingPair(candidate.brand, value, candidate.trim);
    for (const alias of candidate.aliases ?? []) {
      const aliasBrands =
        alias && typeof alias === 'object' && !Array.isArray(alias)
          ? [alias.brand, ...altBrandValuesOf(alias)].filter((value) => value != null)
          : [];
      const values =
        typeof alias === 'string'
          ? [alias]
          : [
              alias.name,
              alias.nameAr,
              alias.name_ar,
              alias.alias_name,
              alias.alias_name_ar,
              ...altNameValuesOf(alias),
              alias.slug,
              alias.alias_slug,
            ].filter((value) => value != null);
      for (const value of values)
        for (const aliasBrand of aliasBrands.length ? aliasBrands : [candidate.brand])
          addPendingPair(aliasBrand, value, candidate.trim);
    }
    /* The held ten in Arabic spelling («شيفروليه/أوبترا», or a Latin brand
       carrying nameAr «أوبترا LS») are the same held models, paired with
       their brand so a Toyota «فان» is not held by Ram's name. */
    const arabicPairs = [
      ...nameArValues.map((value) => [candidate.brand, value]),
      [candidate.brand, candidate.name],
    ];
    for (const alias of candidate.aliases ?? []) {
      if (typeof alias === 'string') arabicPairs.push([candidate.brand, alias]);
      else if (alias && typeof alias === 'object') {
        const aliasBrands = [
          alias.brand,
          alias.brandSlug,
          alias.brand_slug,
          alias.brandName,
          alias.brand_name,
          alias.make,
          alias.manufacturer,
        ].filter((value) => value != null);
        for (const aliasBrand of aliasBrands.length ? aliasBrands : [candidate.brand])
          arabicPairs.push(
            [aliasBrand, alias.nameAr],
            [aliasBrand, alias.name_ar],
            [aliasBrand, alias.alias_name_ar],
            [aliasBrand, alias.name],
          );
      }
    }
    /* A brandless candidate carrying a held model name («Optra»,
       «أوبترا», «Van», slug «optra», an unbranded alias «Optra») has no
       brand to pair with the live 595, so it is held outright rather
       than counted toward the need. */
    const bareHeld =
      !brand &&
      [
        candidate.name,
        candidate.slug,
        ...modelSlugValues,
        ...nameArValues,
        ...(candidate.aliases ?? []).flatMap((alias) => {
          if (typeof alias === 'string') return [alias];
          if (!alias || typeof alias !== 'object' || Array.isArray(alias)) return [];
          if (
            alias.brand ??
            alias.brandSlug ??
            alias.brand_slug ??
            alias.brandName ??
            alias.brand_name ??
            alias.make ??
            alias.manufacturer
          )
            return [];
          return [
            alias.name,
            alias.nameAr,
            alias.name_ar,
            alias.alias_name,
            alias.alias_name_ar,
            alias.slug,
            alias.alias_slug,
          ].filter((value) => value != null);
        }),
      ].some((value) => value != null && isPendingBareModel(value));
    const arabicHeld = arabicPairs.some(([b, m]) => isPendingModelAr(b, m));
    if (bareHeld || arabicHeld || pendingPairs.some(([b, m, tr]) => isPendingModel(b, m, tr))) {
      throw new Error(
        `pending model candidate is held until the live-595 export resolves it: ${candidate.name}`,
      );
    }
    const bareCollision = bareKeys.some((key) => {
      const owners = bareOwners.get(key);
      if (!owners) return false;
      return brand ? owners.has('') : owners.size > 0;
    });
    if (
      bareCollision ||
      keys.some((key) => identities.has(key)) ||
      (modelId && ids.has(`model:${modelId}`))
    ) {
      throw new Error(`duplicate candidate identity in pool: ${candidate.name}`);
    }
    if (id && ids.has(`id:${id}`)) {
      throw new Error(`duplicate candidate id in pool: ${id}`);
    }
    for (const key of keys) identities.add(key);
    for (const key of bareKeys) {
      if (!bareOwners.has(key)) bareOwners.set(key, new Set());
      bareOwners.get(key).add(brand);
    }
    if (modelId) ids.add(`model:${modelId}`);
    if (id) ids.add(`id:${id}`);
    const tier = candidateTier(candidate);
    return { ...candidate, tier, tierName: TIER_NAMES[tier], poolIndex: index };
  });
  annotated.sort(
    (a, b) =>
      a.tier - b.tier ||
      a.dimensions.unresolvedFields - b.dimensions.unresolvedFields ||
      b.dimensions.valueFields - a.dimensions.valueFields ||
      String(a.name ?? a.id ?? '').localeCompare(String(b.name ?? b.id ?? ''), 'en') ||
      a.poolIndex - b.poolIndex,
  );
  const selected = annotated.slice(0, need);
  const deferred = annotated.slice(need);
  const shortfall = Math.max(0, need - annotated.length);
  return {
    need,
    poolSize: annotated.length,
    surplus: Math.max(0, annotated.length - need),
    shortfall,
    // A new batch exists only for an actual shortfall, sized exactly to it.
    newBatchSize: shortfall,
    tiers: TIER_NAMES.map((name, tier) => ({
      tier,
      name,
      candidates: annotated.filter((c) => c.tier === tier).length,
      selected: selected.filter((c) => c.tier === tier).length,
    })),
    ordered: annotated,
    selected,
    deferred,
  };
}
