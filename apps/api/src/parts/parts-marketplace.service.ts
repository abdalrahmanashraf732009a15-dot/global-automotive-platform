import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { surfaceOpen } from '../config/surface-flags';
import { Db } from '../db/db.module';
import { canonicalUploadedPhotoUrl, uploadedPhotoRef } from '../media/uploaded-photo';
import { assertPublicExternalPhotoUrl } from '../media/external-photo-url';
import { ModerationService } from '../moderation/moderation.service';
import { OnModuleInit } from '@nestjs/common';
import {
  CreateOfferDto,
  DealerProfileDto,
  ReviewOfferDto,
  ReviewQueueQueryDto,
  SearchOffersDto,
} from './parts-marketplace.dto';
import {
  PART_TYPES,
  canTransition,
  checkSubmission,
  completenessScore,
  confirmAvailability,
  expandSynonyms,
  guidedMountingPosition,
  normalizeGuidedFields,
  normalizePartNumber,
  offerExpiresAt,
  partFingerprint,
  partNumberErrors,
  partTypeByCode,
  type OfferStatus,
} from './parts-marketplace.domain';
import { cityMatchNames, citySuggestionNames, normalizedTextSql } from './city-aliases';

/**
 * Dealer offers over shared part definitions. Buyer reads only ever see
 * published, unexpired offers from approved dealers; reference-only fitments
 * (the transferred claims) never satisfy a car filter and never raise trust.
 * Reviewer decision (2027-01-01): an unreviewed fitment (`dealer_claim`,
 * «غير مراجع») is never shown as confirmed compatibility and never passes
 * the car-filter/display gate; it stays recorded in that explicit state
 * until a reviewer reviews it with a documented source.
 * There is no payment or commission here: the offer carries the dealer's
 * contact and the buyer deals with the dealer directly.
 */
/* A live suspend/ban penalty hides every buyer read for that seller and
   blocks approval, even though the seller row itself stays approved.
   Creation/submit/renewal already refuse through ModerationService.gate;
   without this, offers published before the penalty stayed on sale. */
const noActiveSellerPenalty = (userIdExpr: string) => `NOT EXISTS (
  SELECT 1 FROM user_penalties up
   WHERE up.user_id = ${userIdExpr}
     AND up.level IN ('suspend', 'ban')
     AND up.revoked_at IS NULL
     AND up.starts_at <= now()
     AND (up.expires_at IS NULL OR up.expires_at > now()))`;

/* Trust badge/rank derivation, shared by buyer search (with or without a
   car filter), sibling offers, the dealer page and the admin queue. A
   reviewed exclusion for the same brand/model with overlapping scope
   vetoes the positive claim everywhere, not only inside a car filter:
   an excluded OEM claim must not lend its badge or ranking anywhere.
   Unreviewed dealer claims keep badge/filter rank 1 for explicit labelling,
   but buyer ordering maps that rank to 0: an unreviewed claim must never
   outrank an offer with no qualifying claim merely for existing. */
/* A dealer claim moves public badge/count only when its author is an
   approved dealer with a live published offer on the same definition.
   A pending dealer's profile or anyone's draft writes the shared
   definition before review; without this, that unreviewed write flipped
   another dealer's published offer to «غير مراجع» with count 1. The
   claim stays recorded and admin-visible; it simply is not public yet.
   Reviewed/OEM fitments are reviewer-raised and need no qualification. */
const qualifiedClaimExpr = (alias = 'f') => `(${alias}.trust_level <> 'dealer_claim'
  OR EXISTS (SELECT 1 FROM part_offers co
              JOIN sellers cs ON cs.id = co.seller_id
             WHERE co.definition_id = ${alias}.definition_id
               AND cs.user_id = ${alias}.created_by_user_id
               AND cs.status = 'approved'
               AND co.status = 'published' AND co.expires_at > now()
               AND ${noActiveSellerPenalty('cs.user_id')}))`;

/* The free-text other_fitments claim is a dealer claim too: it counts and
   shows publicly only when the definition's creator is an approved dealer
   with a live published offer on that definition. A pending dealer's draft
   text must not ride onto another dealer's published offer. Admin reads
   keep the raw text. */
const qualifiedOtherFitmentsExpr = (definitionExpr: string, creatorExpr: string) =>
  `EXISTS (SELECT 1 FROM part_offers co
            JOIN sellers cs ON cs.id = co.seller_id
           WHERE co.definition_id = ${definitionExpr}
             AND cs.id = ${creatorExpr}
             AND cs.status = 'approved'
             AND co.status = 'published' AND co.expires_at > now()
             AND ${noActiveSellerPenalty('cs.user_id')})`;

const otherFitmentsCountExpr = (definitionExpr: string, textExpr: string, creatorExpr: string) =>
  `(CASE WHEN NULLIF(btrim(COALESCE(${textExpr}, '')), '') IS NULL THEN 0
         WHEN ${qualifiedOtherFitmentsExpr(definitionExpr, creatorExpr)} THEN 1
         ELSE 0 END)`;

/* Mounting veto, per axis. A reviewed exclusion vetoes a positive claim
   when every axis the claim states is covered by the exclusion: «أمامي»
   vetoes «أمامي يمين», and «أمامي وخلفي» (both axles) vetoes «أمامي» —
   plain token containment missed the second, so an excluded claim kept
   its reviewed badge and showed as confirmed. «أمامي يمين» still does
   not veto «أمامي شمال»: the side axis does not overlap. Non-axis
   mounting values («داخل التانك») keep containment, and a blank scope
   on either side vetoes generally, as before. */
/* The conjunction rides on the next word in Arabic («أمامي وخلفي»,
   «يمين وشمال» tokenise as وخلفي/وشمال); canonicalise it away or the
   composite exclusion never overlaps the claim it excludes. */
const mountingTokensExpr = (expr: string) =>
  `(SELECT ARRAY(SELECT CASE t
                    WHEN 'وخلفي' THEN 'خلفي'
                    WHEN 'وشمال' THEN 'شمال'
                    WHEN 'ويمين' THEN 'يمين'
                    WHEN 'ويسار' THEN 'يسار'
                    WHEN 'وأمامي' THEN 'أمامي'
                    WHEN 'وامامي' THEN 'امامي'
                    ELSE t END
                  FROM unnest(string_to_array(
                    btrim(regexp_replace(lower(btrim(${expr})), '[^[:alnum:]]+', ' ', 'g')),
                    ' ')) t))::text[]`;
const MOUNTING_AXLE_TOKENS = `ARRAY['أمامي', 'امامي', 'خلفي', 'front', 'rear']`;
const MOUNTING_SIDE_TOKENS = `ARRAY['يمين', 'شمال', 'يسار', 'right', 'left']`;
const mountingAxisOverlapExpr = (eTokens: string, fTokens: string, axisTokens: string) =>
  `(NOT (${eTokens} && ${axisTokens}) OR NOT (${fTokens} && ${axisTokens})
    OR EXISTS (SELECT 1 FROM unnest(${eTokens}) t
                WHERE t = ANY(${axisTokens}) AND t = ANY(${fTokens})))`;
const mountingVetoExpr = (eAlias = 'e', fAlias = 'f') => {
  const eTokens = mountingTokensExpr(`${eAlias}.mounting_position`);
  const fTokens = mountingTokensExpr(`${fAlias}.mounting_position`);
  return `(${eAlias}.mounting_position IS NULL OR btrim(${eAlias}.mounting_position) = ''
               OR ${fAlias}.mounting_position IS NULL OR btrim(${fAlias}.mounting_position) = ''
               OR (${mountingAxisOverlapExpr(eTokens, fTokens, MOUNTING_AXLE_TOKENS)}
                   AND ${mountingAxisOverlapExpr(eTokens, fTokens, MOUNTING_SIDE_TOKENS)}
                   AND NOT EXISTS (SELECT 1 FROM unnest(${eTokens}) t
                                    WHERE t NOT IN ('و', 'and', 'أمامي', 'امامي', 'خلفي', 'front', 'rear',
                                                    'يمين', 'شمال', 'يسار', 'right', 'left')
                                      AND NOT (t = ANY(${fTokens})))))`;
};

const trustRankExpr = (
  definitionExpr: string,
  extraConds = '',
  vetoExtra = '',
  qualifyClaims = true,
) => `COALESCE((
  SELECT max(CASE f.trust_level WHEN 'oem' THEN 3 WHEN 'reviewed' THEN 2 ELSE 1 END)
    FROM part_fitments f
   WHERE f.definition_id = ${definitionExpr}
     AND NOT f.is_reference_only AND NOT f.is_exclusion
     ${qualifyClaims ? `AND ${qualifiedClaimExpr('f')}` : ''}
     ${extraConds}
     AND NOT EXISTS (
       SELECT 1 FROM part_fitments e
        WHERE e.definition_id = f.definition_id
          AND e.is_exclusion AND NOT e.is_reference_only
          AND e.trust_level IN ('reviewed', 'oem')
          AND lower(btrim(e.car_brand)) = lower(btrim(f.car_brand))
          AND lower(btrim(e.car_model)) = lower(btrim(f.car_model))
          AND (e.year_from IS NULL OR f.year_to IS NULL OR e.year_from <= f.year_to)
          AND (e.year_to IS NULL OR f.year_from IS NULL OR e.year_to >= f.year_from)
          AND (e.generation IS NULL OR btrim(e.generation) = ''
               OR f.generation IS NULL OR btrim(f.generation) = ''
               OR lower(btrim(e.generation)) = lower(btrim(f.generation)))
          AND (e.engine IS NULL OR btrim(e.engine) = ''
               OR f.engine IS NULL OR btrim(f.engine) = ''
               OR lower(btrim(e.engine)) = lower(btrim(f.engine)))
          AND (e.trim IS NULL OR btrim(e.trim) = ''
               OR f.trim IS NULL OR btrim(f.trim) = ''
               OR lower(btrim(e.trim)) = lower(btrim(f.trim)))
          AND ${mountingVetoExpr()}
          ${vetoExtra})), 0)`;

@Injectable()
export class PartsMarketplaceService implements OnModuleInit {
  private expiryTimer?: NodeJS.Timeout;
  /** 30-day expiry sweep runs hourly in-process; search also filters expires_at. */
  onModuleInit() {
    const run = () => {
      this.expireStale().catch(() => undefined);
    };
    run();
    this.expiryTimer = setInterval(run, 60 * 60 * 1000);
    this.expiryTimer.unref?.();
  }

  constructor(
    private readonly db: Db,
    // Default keeps direct construction in unit specs working; Nest injects
    // the shared instance from ModerationModule.
    private readonly moderation: ModerationService = new ModerationService(db),
  ) {}

  types() {
    return PART_TYPES;
  }

  async suggestions(q?: string) {
    const needle = (q ?? '')
      .trim()
      .slice(0, 120)
      .replace(/[\\%_]/g, '\\$&');
    const like = needle ? `%${needle}%` : '%';
    /* Cities suggest across languages and spellings: «القاه» and `Cai`
       both suggest the stored `Cairo` and «القاهرة», and «الاسكندريه»
       the stored «الإسكندرية» — the stored value is returned as written,
       never rewritten to the spelling the buyer typed, and a city never
       suggests its governorate (طنطا does not suggest الغربية). */
    const cityLikes = citySuggestionNames((q ?? '').trim().slice(0, 120)).map(
      (name) => `%${name.replace(/[\\%_]/g, '\\$&')}%`,
    );
    const [manufacturers, marketNames, cities] = await Promise.all([
      this.db.query<{ v: string }>(
        `SELECT DISTINCT d.manufacturer AS v FROM part_definitions d
          JOIN part_offers o ON o.definition_id=d.id
          JOIN sellers s ON s.id=o.seller_id
          WHERE d.manufacturer ILIKE $1 AND o.status='published' AND o.expires_at > now()
            AND s.status='approved' AND ${noActiveSellerPenalty('s.user_id')} ORDER BY 1 LIMIT 20`,
        [like],
      ),
      this.db.query<{ v: string }>(
        `SELECT DISTINCT d.market_name AS v FROM part_definitions d
          JOIN part_offers o ON o.definition_id=d.id
          JOIN sellers s ON s.id=o.seller_id
          WHERE d.market_name ILIKE $1 AND o.status='published' AND o.expires_at > now()
            AND s.status='approved' AND ${noActiveSellerPenalty('s.user_id')} ORDER BY 1 LIMIT 20`,
        [like],
      ),
      this.db.query<{ v: string }>(
        `SELECT DISTINCT o.city AS v FROM part_offers o
          JOIN sellers s ON s.id=o.seller_id
          WHERE ${normalizedTextSql('o.city', { city: true })} LIKE ANY($1::text[])
            AND o.status='published' AND o.expires_at > now()
            AND s.status='approved' AND ${noActiveSellerPenalty('s.user_id')} ORDER BY 1 LIMIT 20`,
        [cityLikes.length ? cityLikes : ['%']],
      ),
    ]);
    return {
      manufacturers: manufacturers.map((r) => r.v),
      marketNames: marketNames.map((r) => r.v),
      cities: cities.map((r) => r.v),
      types: PART_TYPES.map((t) => ({
        code: t.code,
        nameAr: t.nameAr,
        nameEn: t.nameEn,
        guidedFields: t.guidedFields,
      })),
    };
  }

  async search(dto: SearchOffersDto) {
    const take = dto.take ?? 24;
    const skip = dto.skip ?? 0;
    const expanded = dto.q
      ? expandSynonyms(dto.q)
      : { typeCodes: [], terms: [], numberCandidate: '', numberCandidates: [] as string[] };
    const typeCodes = dto.type ? [dto.type] : expanded.typeCodes;
    const params: unknown[] = [];
    const where: string[] = [
      `o.status = 'published'`,
      `o.expires_at > now()`,
      `s.status = 'approved'`,
      noActiveSellerPenalty('s.user_id'),
    ];
    const push = (v: unknown) => `$${params.push(v)}`;
    if (typeCodes.length) where.push(`d.part_type_code = ANY(${push(typeCodes)}::text[])`);
    if (dto.condition) where.push(`o.condition = ${push(dto.condition)}`);
    const like = (value: string) => `%${value.replace(/[\\%_]/g, '\\$&')}%`;
    /* A number token in «بوجيهات 12345» is matched against the number
       columns below, not as free text in name/manufacturer/model, where it
       would exclude the very part carrying that exact number. */
    const textTerms = expanded.terms;
    for (const term of textTerms) {
      const p = push(like(term));
      /* The term arrives folded (normalizeText: همزة/ة/ى unified, case
         dropped), so the column is folded the same way in SQL before
         comparing — otherwise «مراية» (term «مرايه») never matched a
         part stored as «مراية», and only pre-folded spellings were
         findable. Both sides folded, LIKE needs no case folding. */
      where.push(
        `(${normalizedTextSql('d.market_name')} LIKE ${p}
          OR ${normalizedTextSql('d.manufacturer')} LIKE ${p}
          OR ${normalizedTextSql('d.part_model')} LIKE ${p})`,
      );
    }
    // Car filters are satisfied only by a reviewed fitment (reviewed/oem,
    // non-reference, non-exclusion) and vetoed only by a reviewed exclusion.
    // An unreviewed dealer claim neither satisfies nor vetoes the filter.
    const carConds: string[] = [];
    const exclusionConds: string[] = [];
    if (dto.carBrand) {
      const cond = `lower(btrim(f.car_brand)) = lower(btrim(${push(dto.carBrand)}))`;
      carConds.push(cond);
      exclusionConds.push(cond);
    }
    if (dto.carModel) {
      const cond = `lower(btrim(f.car_model)) = lower(btrim(${push(dto.carModel)}))`;
      carConds.push(cond);
      exclusionConds.push(cond);
    }
    if (dto.year) {
      const p = push(dto.year);
      /* Positive proof needs an explicit year bound: a reviewed claim with
         no year/generation scope was never reviewed for every year, so
         blank scope must not satisfy a year filter. A generation label
         without years likewise cannot prove this model year. An exclusion
         with no years still excludes the named car generally. */
      carConds.push(`(f.year_from IS NOT NULL OR f.year_to IS NOT NULL)`);
      carConds.push(`(f.year_from IS NULL OR f.year_from <= ${p})`);
      carConds.push(`(f.year_to IS NULL OR f.year_to >= ${p})`);
      exclusionConds.push(`(f.year_from IS NULL OR f.year_from <= ${p})`);
      exclusionConds.push(`(f.year_to IS NULL OR f.year_to >= ${p})`);
    }
    if (dto.engine) {
      const p = push(dto.engine);
      /* Blank engine/trim is unstated scope, not "all engines/trims": only
         an explicit reviewed value satisfies that filter. A blank reviewed
         exclusion still vetoes the named car generally. */
      carConds.push(`lower(btrim(f.engine)) = lower(btrim(${p}))`);
      exclusionConds.push(
        `(f.engine IS NULL OR btrim(f.engine) = '' OR lower(btrim(f.engine)) = lower(btrim(${p})))`,
      );
    }
    if (dto.trim) {
      const p = push(dto.trim);
      carConds.push(`lower(btrim(f.trim)) = lower(btrim(${p}))`);
      exclusionConds.push(
        `(f.trim IS NULL OR btrim(f.trim) = '' OR lower(btrim(f.trim)) = lower(btrim(${p})))`,
      );
    }
    /* A reviewed exclusion with no mounting position excludes the car
       generally, so it vetoes a mounting-filtered search too; only the
       positive proof needs the position itself. */
    if (dto.mountingPosition) {
      const p = push(dto.mountingPosition);
      /* Token-exact, not substring: a reviewed LX fitment must not satisfy
         an LXS car under a reviewed badge, while a composite two-axis
         position («أمامي يمين») satisfies either component filter and a
         composite filter requires every stated component. A reviewed
         exclusion vetoes when its stated position is contained in the
         filter («أمامي» excludes a front-right search too). */
      const tokens = (expr: string) =>
        `string_to_array(regexp_replace(lower(btrim(${expr})), '[^[:alnum:]]+', ' ', 'g'), ' ')`;
      carConds.push(`${tokens('f.mounting_position')} @> ${tokens(p)}`);
      /* No mounting condition against the filter itself: the veto
         compares the exclusion with the qualifying claim's own scope
         (scopeOverlap below). Requiring the filter to contain the
         exclusion let a front-only exclusion miss a front-right claim
         in a right-only search, and an exact front-right exclusion miss
         in a front-only search — the excluded claim showed reviewed. */
    }
    /* The exclusion veto is tied to the same brand/model as a qualifying
       positive fitment: a Camry exclusion must not hide a Corolla offer
       in a brand-only search, and a Hyundai exclusion must not hide a
       Toyota offer in a year-only search. Blank scope on that same car
       still vetoes generally via exclusionConds. The trust badge/rank below
       applies the same veto, so an excluded OEM claim cannot lend its badge
       to an offer that qualified only through another reviewed fitment. */
    /* The veto also compares the exclusion's scope with the positive
       claim's own scope, exactly as trustRankExpr does: a front-only
       exclusion vetoes a front-right claim even in a right-only search,
       a generation-only exclusion vetoes a same-generation claim, and an
       exclusion for another engine/trim/generation does not hide this
       claim in a brand-only search. */
    const scopeOverlap = `(e.year_from IS NULL OR f.year_to IS NULL OR e.year_from <= f.year_to)
          AND (e.year_to IS NULL OR f.year_from IS NULL OR e.year_to >= f.year_from)
          AND (e.generation IS NULL OR btrim(e.generation) = ''
               OR f.generation IS NULL OR btrim(f.generation) = ''
               OR lower(btrim(e.generation)) = lower(btrim(f.generation)))
          AND (e.engine IS NULL OR btrim(e.engine) = ''
               OR f.engine IS NULL OR btrim(f.engine) = ''
               OR lower(btrim(e.engine)) = lower(btrim(f.engine)))
          AND (e.trim IS NULL OR btrim(e.trim) = ''
               OR f.trim IS NULL OR btrim(f.trim) = ''
               OR lower(btrim(e.trim)) = lower(btrim(f.trim)))
          AND ${mountingVetoExpr()}`;
    const exclusionForCar = [
      ...exclusionConds.map((c) => c.replaceAll('f.', 'e.')),
      scopeOverlap,
    ].join(' AND ');
    if (carConds.length) {
      where.push(
        `EXISTS (SELECT 1 FROM part_fitments f WHERE f.definition_id = d.id
           AND NOT f.is_exclusion AND NOT f.is_reference_only
           AND f.trust_level IN ('reviewed', 'oem') AND ${carConds.join(' AND ')}
           AND NOT EXISTS (SELECT 1 FROM part_fitments e
                            WHERE e.definition_id = d.id
                              AND e.is_exclusion AND NOT e.is_reference_only
                              AND e.trust_level IN ('reviewed', 'oem')
                              AND lower(btrim(e.car_brand)) = lower(btrim(f.car_brand))
                              AND lower(btrim(e.car_model)) = lower(btrim(f.car_model))
                              AND ${exclusionForCar}))`,
      );
    }
    const numberParam = expanded.numberCandidates.length ? push(expanded.numberCandidates) : null;
    const exactExpr = numberParam
      ? `(d.manufacturer_number_norm = ANY(${numberParam}::text[])
          OR d.oem_number_norm = ANY(${numberParam}::text[])
          OR EXISTS (SELECT 1 FROM unnest(d.alternate_numbers) n
                      WHERE regexp_replace(
                              upper(translate(n, '٠١٢٣٤٥٦٧٨٩', '0123456789')),
                              '[^A-Z0-9]', '', 'g') = ANY(${numberParam}::text[])))`
      : 'false';
    if (numberParam) {
      /* Any digit chunk in the query is a number search («ILZKR7B-11»,
         «NGK ILZKR7B-11», «تيل فرامل ATE 12345»); the maker/market words
         beside it already ride as type and free-text conditions. */
      where.push(exactExpr);
    }
    /* Proximity is by place, not by spelling: asking for «القاهرة»
       ranks offers stored as `Cairo`/`القاهره` first and vice versa,
       while طنطا offers do not rank as الغربية ones — city and
       governorate are different stored values and stay different. */
    const cityParam = dto.city ? push(cityMatchNames(dto.city)) : null;
    const rows = await this.db.query(
      `SELECT * FROM (
         SELECT o.id, o.condition, o.quantity, o.price_amount, o.currency_code, o.city,
              o.pickup_available, o.delivery_available, o.warranty, o.completeness,
              o.published_at, o.last_confirmed_at, o.expires_at,
              d.id AS definition_id, d.part_type_code, d.market_name, d.manufacturer,
              d.part_model, d.manufacturer_number, d.oem_number, d.no_visible_number,
              s.slug AS dealer_slug, s.display_name AS dealer_name,
              ${exactExpr} AS exact_number_match,
              ${trustRankExpr('d.id', carConds.length ? `AND ${carConds.join(' AND ')} AND NOT EXISTS (SELECT 1 FROM part_fitments e WHERE e.definition_id = d.id AND e.is_exclusion AND NOT e.is_reference_only AND e.trust_level IN ('reviewed', 'oem') AND lower(btrim(e.car_brand)) = lower(btrim(f.car_brand)) AND lower(btrim(e.car_model)) = lower(btrim(f.car_model)) AND ${exclusionForCar})` : '', carConds.length ? `AND ${exclusionForCar}` : '')} AS trust_rank,
              ((SELECT count(*) FROM part_fitments f
                WHERE f.definition_id = d.id AND NOT f.is_reference_only AND NOT f.is_exclusion
                  AND f.trust_level = 'dealer_claim'
                  AND ${qualifiedClaimExpr('f')})
               + ${otherFitmentsCountExpr('d.id', 'd.other_fitments', 'd.created_by_seller_id')})
                AS unreviewed_fitment_count, /* +1: other_fitments text claim */
              (SELECT count(*) FROM part_offer_photos ph WHERE ph.offer_id = o.id) AS photo_count,
              count(*) OVER () AS total_count
         FROM part_offers o
         JOIN part_definitions d ON d.id = o.definition_id
         JOIN sellers s ON s.id = o.seller_id
        WHERE ${where.join(' AND ')}
       ) ranked
        ORDER BY exact_number_match DESC,
                 (CASE WHEN trust_rank = 1 THEN 0 ELSE trust_rank END) DESC,
                 completeness DESC,
                 ${cityParam ? `(${normalizedTextSql('city', { city: true })} = ANY(${cityParam}::text[])) DESC,` : ''}
                 COALESCE(last_confirmed_at, published_at) DESC,
                 price_amount ASC, id ASC
        LIMIT ${push(take)} OFFSET ${push(skip)}`,
      params,
    );
    return {
      items: rows.map((r: Record<string, unknown>) => ({
        ...r,
        trustLevel:
          r.trust_rank === 3
            ? 'oem'
            : r.trust_rank === 2
              ? 'reviewed'
              : r.trust_rank === 1
                ? 'dealer_claim'
                : 'none',
      })),
      total: rows.length ? Number((rows[0] as Record<string, unknown>).total_count) : 0,
      take,
      skip,
      expandedQuery: expanded,
    };
  }

  /** One published offer, its definition, fitments, photos and sibling offers. */
  async offerDetail(id: string) {
    const offers = await this.db.query(
      `SELECT o.id, o.definition_id, o.condition, o.quantity, o.price_amount,
              o.currency_code, o.city, o.pickup_available, o.delivery_available,
              o.delivery_note, o.warranty, o.contact_phone, o.contact_whatsapp,
              o.completeness, o.published_at, o.last_confirmed_at, o.expires_at,
              d.part_type_code, d.market_name, d.manufacturer, d.part_model,
              d.manufacturer_number, d.oem_number, d.alternate_numbers,
              d.country_of_origin, d.manufacture_year,
              /* Dealer prose and guided fields are dealer claims too: a
                 pending or penalised creator's text must not ride onto
                 another dealer's published offer (admin reads keep raw). */
              CASE WHEN ${qualifiedOtherFitmentsExpr('d.id', 'd.created_by_seller_id')}
                   THEN d.description END AS description,
              CASE WHEN ${qualifiedOtherFitmentsExpr('d.id', 'd.created_by_seller_id')}
                   THEN d.notes END AS notes,
              CASE WHEN ${qualifiedOtherFitmentsExpr('d.id', 'd.created_by_seller_id')}
                   THEN d.other_fitments END AS other_fitments,
              CASE WHEN ${qualifiedOtherFitmentsExpr('d.id', 'd.created_by_seller_id')}
                   THEN d.guided_fields ELSE '{}'::jsonb END AS guided_fields,
              d.no_visible_number, d.fingerprint,
              s.slug AS dealer_slug, s.display_name AS dealer_name, s.city AS dealer_city,
              s.phone AS dealer_phone, s.whatsapp AS dealer_whatsapp
         FROM part_offers o
         JOIN part_definitions d ON d.id = o.definition_id
         JOIN sellers s ON s.id = o.seller_id
        WHERE o.id = $1 AND o.status = 'published' AND o.expires_at > now()
          AND s.status = 'approved' AND ${noActiveSellerPenalty('s.user_id')}`,
      [id],
    );
    const offer = offers[0] as Record<string, unknown> | undefined;
    if (!offer) throw new NotFoundException('offer not found');
    offer.guided_fields = normalizeGuidedFields(
      String(offer.part_type_code ?? ''),
      (offer.guided_fields as Record<string, string> | null) ?? {},
    ).values;
    const [fitments, unreviewed, photos, siblings] = await Promise.all([
      /* Public detail shows reviewed compatibility only. Unreviewed claims
         stay recorded as «غير مراجع» and are reported as a count, never as
         a confirmed fitment for a named car. A positive claim vetoed by a
         reviewed exclusion of overlapping scope is not shown as confirmed
         here either — the same veto the badge, filter and ranking apply —
         while the exclusion row itself stays visible. */
      this.db.query(
        `SELECT f.id, f.car_brand, f.car_model, f.year_from, f.year_to, f.generation,
                f.engine, f.trim, f.mounting_position, f.is_exclusion, f.trust_level
           FROM part_fitments f
          WHERE f.definition_id = $1 AND NOT f.is_reference_only
            AND f.trust_level IN ('reviewed', 'oem')
            AND (f.is_exclusion OR NOT EXISTS (
              SELECT 1 FROM part_fitments e
               WHERE e.definition_id = f.definition_id
                 AND e.is_exclusion AND NOT e.is_reference_only
                 AND e.trust_level IN ('reviewed', 'oem')
                 AND lower(btrim(e.car_brand)) = lower(btrim(f.car_brand))
                 AND lower(btrim(e.car_model)) = lower(btrim(f.car_model))
                 AND (e.year_from IS NULL OR f.year_to IS NULL OR e.year_from <= f.year_to)
                 AND (e.year_to IS NULL OR f.year_from IS NULL OR e.year_to >= f.year_from)
                 AND (e.generation IS NULL OR btrim(e.generation) = ''
                      OR f.generation IS NULL OR btrim(f.generation) = ''
                      OR lower(btrim(e.generation)) = lower(btrim(f.generation)))
                 AND (e.engine IS NULL OR btrim(e.engine) = ''
                      OR f.engine IS NULL OR btrim(f.engine) = ''
                      OR lower(btrim(e.engine)) = lower(btrim(f.engine)))
                 AND (e.trim IS NULL OR btrim(e.trim) = ''
                      OR f.trim IS NULL OR btrim(f.trim) = ''
                      OR lower(btrim(e.trim)) = lower(btrim(f.trim)))
                 AND ${mountingVetoExpr()}))
          ORDER BY f.is_exclusion, f.car_brand, f.car_model`,
        [offer.definition_id],
      ),
      this.db.query<{ unreviewed_count: string }>(
        `SELECT count(*) AS unreviewed_count FROM part_fitments f
          WHERE f.definition_id = $1 AND NOT f.is_reference_only AND NOT f.is_exclusion
            AND f.trust_level = 'dealer_claim'
            AND ${qualifiedClaimExpr('f')}`,
        [offer.definition_id],
      ),
      this.db.query(
        `SELECT kind, url, sort_order FROM part_offer_photos
          WHERE offer_id = $1 ORDER BY sort_order`,
        [id],
      ),
      this.db.query(
        `SELECT * FROM (
           SELECT o.id, o.condition, o.price_amount, o.currency_code, o.city, o.completeness,
                o.expires_at, s.slug AS dealer_slug, s.display_name AS dealer_name,
                ${trustRankExpr('o.definition_id')} AS trust_rank,
                (SELECT ph.url FROM part_offer_photos ph
                  WHERE ph.offer_id = o.id ORDER BY ph.sort_order LIMIT 1) AS photo_url,
                ((SELECT count(*) FROM part_fitments f
                  WHERE f.definition_id = o.definition_id AND NOT f.is_reference_only AND NOT f.is_exclusion
                    AND f.trust_level = 'dealer_claim'
                  AND ${qualifiedClaimExpr('f')})
                 + ${otherFitmentsCountExpr(
                   'o.definition_id',
                   '(SELECT other_fitments FROM part_definitions WHERE id = o.definition_id)',
                   '(SELECT created_by_seller_id FROM part_definitions WHERE id = o.definition_id)',
                 )}) AS unreviewed_fitment_count
           FROM part_offers o JOIN sellers s ON s.id = o.seller_id
          WHERE o.definition_id = $1 AND o.id <> $2 AND o.status = 'published'
            AND o.expires_at > now() AND s.status = 'approved'
            AND ${noActiveSellerPenalty('s.user_id')}
         ) ranked
          ORDER BY (CASE WHEN trust_rank = 1 THEN 0 ELSE trust_rank END) DESC,
                   completeness DESC, price_amount ASC, id ASC`,
        [offer.definition_id, id],
      ),
    ]);
    return {
      offer,
      fitments,
      unreviewedFitmentCount:
        Number(unreviewed[0]?.unreviewed_count ?? 0) +
        (typeof offer.other_fitments === 'string' && offer.other_fitments.trim() ? 1 : 0),
      photos,
      otherOffersForSamePart: siblings.map((r: Record<string, unknown>) => ({
        ...r,
        trustLevel:
          r.trust_rank === 3
            ? 'oem'
            : r.trust_rank === 2
              ? 'reviewed'
              : r.trust_rank === 1
                ? 'dealer_claim'
                : 'none',
      })),
    };
  }

  /** Public dealer page: approved dealers only, with their live offers. */
  async dealerPage(slug: string) {
    const dealers = await this.db.query(
      `SELECT id, slug, display_name, city, address, phone, whatsapp, description, created_at
         FROM sellers WHERE slug = $1 AND status = 'approved'
           AND ${noActiveSellerPenalty('sellers.user_id')}`,
      [slug],
    );
    const dealer = dealers[0] as Record<string, unknown> | undefined;
    if (!dealer) throw new NotFoundException('dealer not found');
    const rows = await this.db.query(
      `SELECT o.id, o.condition, o.price_amount, o.currency_code, o.city, o.completeness,
              o.expires_at, d.part_type_code, d.market_name, d.manufacturer, d.part_model,
              d.manufacturer_number, d.oem_number,
              ${trustRankExpr('d.id')} AS trust_rank,
              ((SELECT count(*) FROM part_fitments f
                WHERE f.definition_id = d.id AND NOT f.is_reference_only AND NOT f.is_exclusion
                  AND f.trust_level = 'dealer_claim'
                  AND ${qualifiedClaimExpr('f')})
               + ${otherFitmentsCountExpr('d.id', 'd.other_fitments', 'd.created_by_seller_id')})
                AS unreviewed_fitment_count,
              (SELECT ph.url FROM part_offer_photos ph
                WHERE ph.offer_id = o.id ORDER BY ph.sort_order LIMIT 1) AS photo_url
         FROM part_offers o JOIN part_definitions d ON d.id = o.definition_id
        WHERE o.seller_id = $1 AND o.status = 'published' AND o.expires_at > now()
        ORDER BY COALESCE(o.last_confirmed_at, o.published_at) DESC`,
      [dealer.id],
    );
    const offers = rows.map((r: Record<string, unknown>) => {
      const { trust_rank: _trustRank, ...rest } = r;
      void _trustRank;
      return {
        ...rest,
        trustLevel:
          r.trust_rank === 3
            ? 'oem'
            : r.trust_rank === 2
              ? 'reviewed'
              : r.trust_rank === 1
                ? 'dealer_claim'
                : 'none',
      };
    });
    return { dealer, offers, offerCount: offers.length };
  }

  async upsertDealerProfile(userId: string, dto: DealerProfileDto) {
    /* A suspended/banned account writes no dealer identity either: the
       profile text is shown to the reviewer (and, once approved, buyers),
       so it must not be authored under a penalty like offer content. */
    await this.moderation.gate(userId, 'offer');
    const slugBase =
      dto.displayName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'dealer';
    const rows = await this.db.query(
      `INSERT INTO sellers (user_id, display_name, slug, city, address, phone, whatsapp, description, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending')
       ON CONFLICT (user_id) DO UPDATE SET
         /* Partial update: an omitted field (NULL parameter) keeps the
            stored value. Selling a part re-sends only name/city/phone/
            whatsapp; it must not erase address/description or bounce an
            approved dealer back to pending for fields never sent. */
         display_name = EXCLUDED.display_name,
         city = COALESCE(EXCLUDED.city, sellers.city),
         address = COALESCE(EXCLUDED.address, sellers.address),
         phone = COALESCE(EXCLUDED.phone, sellers.phone),
         whatsapp = COALESCE(EXCLUDED.whatsapp, sellers.whatsapp),
         description = COALESCE(EXCLUDED.description, sellers.description),
         status = CASE
           WHEN sellers.status = 'approved' AND (
             sellers.display_name IS DISTINCT FROM EXCLUDED.display_name OR
             sellers.city IS DISTINCT FROM COALESCE(EXCLUDED.city, sellers.city) OR
             sellers.address IS DISTINCT FROM COALESCE(EXCLUDED.address, sellers.address) OR
             sellers.phone IS DISTINCT FROM COALESCE(EXCLUDED.phone, sellers.phone) OR
             sellers.whatsapp IS DISTINCT FROM COALESCE(EXCLUDED.whatsapp, sellers.whatsapp) OR
             sellers.description IS DISTINCT FROM COALESCE(EXCLUDED.description, sellers.description)
           ) THEN 'pending'
           ELSE sellers.status
         END,
         approved_at = CASE
           WHEN sellers.status = 'approved' AND (
             sellers.display_name IS DISTINCT FROM EXCLUDED.display_name OR
             sellers.city IS DISTINCT FROM COALESCE(EXCLUDED.city, sellers.city) OR
             sellers.address IS DISTINCT FROM COALESCE(EXCLUDED.address, sellers.address) OR
             sellers.phone IS DISTINCT FROM COALESCE(EXCLUDED.phone, sellers.phone) OR
             sellers.whatsapp IS DISTINCT FROM COALESCE(EXCLUDED.whatsapp, sellers.whatsapp) OR
             sellers.description IS DISTINCT FROM COALESCE(EXCLUDED.description, sellers.description)
           ) THEN NULL
           ELSE sellers.approved_at
         END,
         updated_at = now()
       RETURNING id, slug, display_name, status, city, phone, whatsapp`,
      [
        userId,
        dto.displayName,
        `${slugBase}-${userId.slice(0, 8)}`,
        dto.city ?? null,
        dto.address ?? null,
        dto.phone ?? null,
        dto.whatsapp ?? null,
        dto.description ?? null,
      ],
    );
    return rows[0];
  }

  private async sellerFor(userId: string) {
    const rows = await this.db.query<{ id: string; status: string }>(
      `SELECT id, status FROM sellers WHERE user_id = $1`,
      [userId],
    );
    if (!rows[0])
      throw new BadRequestException('create a dealer profile first (POST /part-dealers/me)');
    return rows[0];
  }

  /** Stored-photo gate shared by creation, approval and availability renewal. */
  private assertStoredPhotosAllowed(
    photos: { url: string }[],
    ownerUserId: string,
    verifyExternal: boolean,
  ) {
    const uploadedRefs = photos
      .map((photo) => uploadedPhotoRef(photo.url))
      .filter((ref) => ref !== null);
    for (const ref of uploadedRefs) {
      const surface = ref?.kind === 'community' ? 'communityPhotoUpload' : 'partPhotoUpload';
      if (!surfaceOpen(surface)) {
        throw new ForbiddenException({
          code: 'FEATURE_CLOSED',
          message: `The ${surface} surface is not open on this deployment`,
        });
      }
    }
    if (uploadedRefs.some((ref) => ref?.kind !== 'parts')) {
      /* A community upload attached to an offer would be accepted here but
         refused by the part-photo serving gate (no live offer reference
         under that kind), so refuse the mismatch at write time. */
      throw new BadRequestException({
        code: 'PHOTO_KIND_MISMATCH',
        message: 'a part offer can only attach part photos',
      });
    }
    if (uploadedRefs.some((ref) => ref?.owner !== ownerUserId)) {
      throw new ForbiddenException({
        code: 'PHOTO_NOT_OWNED',
        message: 'an uploaded photo can only be attached by its owner',
      });
    }
    if (verifyExternal) {
      for (const photo of photos) {
        if (!uploadedPhotoRef(photo.url)) assertPublicExternalPhotoUrl(photo.url);
      }
    }
    return uploadedRefs.length;
  }

  /* Advisory per-seller lock held across spam assessment + write, so a
     parallel request assesses against its predecessor committed. Unit
     fakes without a transaction helper run directly. */
  private async withSellerLock<T>(sellerId: string, fn: () => Promise<T>): Promise<T> {
    if (typeof this.db.transaction !== 'function') return fn();
    return this.db.transaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `vision:offer-seller:${sellerId}`,
      ]);
      return fn();
    });
  }

  async createOffer(userId: string, dto: CreateOfferDto) {
    /* Storage decision: while part-photo upload is closed (production,
       until free durable storage is proven), a new offer cannot attach an
       uploaded local-disk photo through the back door. External photo URLs
       stay allowed and are verified by the reviewer before approval. */
    this.assertStoredPhotosAllowed(dto.photos, userId, true);
    // Suspend/ban refuse offer creation; warn holds it to stricter review.
    const gate = await this.moderation.gate(userId, 'offer');
    if (!partTypeByCode(dto.partTypeCode)) throw new BadRequestException('unknown part type');
    /* Guided fields write onto the shared definition even for a draft, so
       unknown keys are refused before any dealer/definition write, not
       merely held back at review. */
    const guided = normalizeGuidedFields(dto.partTypeCode, dto.guidedFields);
    if (guided.errors.length)
      throw new BadRequestException({ code: 'INVALID_GUIDED_FIELDS', errors: guided.errors });
    dto.guidedFields = guided.values;
    /* Even a draft writes the shared definition, so a punctuation-only
       "number" (which normalizes to nothing and cannot be searched or
       fingerprinted) is refused before any write, draft or not. */
    const numberErrors = partNumberErrors(dto);
    if (numberErrors.length)
      throw new BadRequestException({ code: 'INVALID_PART_NUMBER', errors: numberErrors });
    /* A reversed fitment year range violates a database constraint, so
       even a draft must refuse it here with a validation error instead
       of failing the insert as a 500. */
    if (
      dto.fitments.some(
        (fit) => fit.yearFrom != null && fit.yearTo != null && fit.yearFrom > fit.yearTo,
      )
    )
      throw new BadRequestException({
        code: 'INVALID_FITMENT_YEARS',
        message: 'fitment year range is reversed',
      });
    const check = checkSubmission(dto);
    if (!dto.saveAsDraft && !check.ok)
      throw new BadRequestException({ code: 'INCOMPLETE_OFFER', errors: check.errors });
    const seller = await this.sellerFor(userId);
    /* A suspended dealer writes nothing: creation touches the shared part
       definition and its fitments immediately, before any review, so a
       suspended account must not move other dealers' public counts or
       source notes. Pending dealers may draft; approval still gates
       publication and the seller-status check at approval. */
    if (seller.status === 'suspended')
      throw new ForbiddenException({
        code: 'DEALER_SUSPENDED',
        message: 'A suspended dealer cannot create offers',
      });
    const fingerprint = partFingerprint(dto);
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      /* Spam assessment reads the seller's recent/duplicate offers and
         the insert writes the next one: serialise per seller (the
         community author lock pattern) so parallel identical offers
         cannot all assess against an empty history and enter review
         without stricter review. The lock is held to COMMIT, so each
         request assesses against its predecessor committed. */
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `vision:offer-seller:${seller.id}`,
      ]);
      // Offers are reviewed before publishing anyway; a spam verdict
      // (rate / duplicate / links) or a warned dealer raises stricter
      // review and the reasons are stored for the reviewer.
      const spam = await this.moderation.assessOffer(
        seller.id,
        [dto.marketName, dto.manufacturer, dto.description ?? '', dto.notes ?? ''].join(' '),
        fingerprint,
        gate.warned,
      );
      const stricterReview = check.stricterReview || spam.held;
      const def = await client.query(
        `INSERT INTO part_definitions
           (fingerprint, part_type_code, market_name, manufacturer, part_model,
            manufacturer_number, oem_number, alternate_numbers,
            manufacturer_number_norm, oem_number_norm, country_of_origin,
            manufacture_year, description, notes, other_fitments, guided_fields,
            no_visible_number, created_by_seller_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         ON CONFLICT (fingerprint) DO UPDATE SET
           /* A draft/pending dealer writes the shared definition before
              review; if that first write left identity fields blank, a
              later APPROVED dealer's submission may fill only the blanks.
              Non-blank stored identity is never overwritten, dealer prose
              (description/notes/other_fitments) is never filled this way,
              and an unapproved dealer repairs nothing. A definition with
              a live published offer is never filled at all: this draft or
              in-review write must not move another dealer's public
              identity (numbers, exact-number search, ranking) before a
              reviewer has seen it. */
           market_name = CASE WHEN ($19::boolean AND NOT EXISTS (
                              SELECT 1 FROM part_offers live_offer
                               WHERE live_offer.definition_id = part_definitions.id
                                 AND live_offer.status = 'published'
                                 AND live_offer.expires_at > now())) AND btrim(part_definitions.market_name) = ''
                              THEN EXCLUDED.market_name ELSE part_definitions.market_name END,
           manufacturer = CASE WHEN ($19::boolean AND NOT EXISTS (
                              SELECT 1 FROM part_offers live_offer
                               WHERE live_offer.definition_id = part_definitions.id
                                 AND live_offer.status = 'published'
                                 AND live_offer.expires_at > now())) AND btrim(part_definitions.manufacturer) = ''
                               THEN EXCLUDED.manufacturer ELSE part_definitions.manufacturer END,
           part_model = CASE WHEN ($19::boolean AND NOT EXISTS (
                              SELECT 1 FROM part_offers live_offer
                               WHERE live_offer.definition_id = part_definitions.id
                                 AND live_offer.status = 'published'
                                 AND live_offer.expires_at > now())) AND btrim(coalesce(part_definitions.part_model, '')) = ''
                             THEN EXCLUDED.part_model ELSE part_definitions.part_model END,
           manufacturer_number = CASE WHEN ($19::boolean AND NOT EXISTS (
                              SELECT 1 FROM part_offers live_offer
                               WHERE live_offer.definition_id = part_definitions.id
                                 AND live_offer.status = 'published'
                                 AND live_offer.expires_at > now()))
                                        AND btrim(coalesce(part_definitions.manufacturer_number, '')) = ''
                                      THEN EXCLUDED.manufacturer_number
                                      ELSE part_definitions.manufacturer_number END,
           manufacturer_number_norm = CASE WHEN ($19::boolean AND NOT EXISTS (
                              SELECT 1 FROM part_offers live_offer
                               WHERE live_offer.definition_id = part_definitions.id
                                 AND live_offer.status = 'published'
                                 AND live_offer.expires_at > now()))
                                             AND btrim(coalesce(part_definitions.manufacturer_number, '')) = ''
                                           THEN EXCLUDED.manufacturer_number_norm
                                           ELSE part_definitions.manufacturer_number_norm END,
           oem_number = CASE WHEN ($19::boolean AND NOT EXISTS (
                              SELECT 1 FROM part_offers live_offer
                               WHERE live_offer.definition_id = part_definitions.id
                                 AND live_offer.status = 'published'
                                 AND live_offer.expires_at > now())) AND btrim(coalesce(part_definitions.oem_number, '')) = ''
                             THEN EXCLUDED.oem_number ELSE part_definitions.oem_number END,
           oem_number_norm = CASE WHEN ($19::boolean AND NOT EXISTS (
                              SELECT 1 FROM part_offers live_offer
                               WHERE live_offer.definition_id = part_definitions.id
                                 AND live_offer.status = 'published'
                                 AND live_offer.expires_at > now())) AND btrim(coalesce(part_definitions.oem_number, '')) = ''
                                  THEN EXCLUDED.oem_number_norm ELSE part_definitions.oem_number_norm END,
           alternate_numbers = CASE WHEN ($19::boolean AND NOT EXISTS (
                              SELECT 1 FROM part_offers live_offer
                               WHERE live_offer.definition_id = part_definitions.id
                                 AND live_offer.status = 'published'
                                 AND live_offer.expires_at > now()))
                                      AND coalesce(array_length(part_definitions.alternate_numbers, 1), 0) = 0
                                    THEN EXCLUDED.alternate_numbers
                                    ELSE part_definitions.alternate_numbers END,
           country_of_origin = CASE WHEN ($19::boolean AND NOT EXISTS (
                              SELECT 1 FROM part_offers live_offer
                               WHERE live_offer.definition_id = part_definitions.id
                                 AND live_offer.status = 'published'
                                 AND live_offer.expires_at > now()))
                                      AND btrim(coalesce(part_definitions.country_of_origin, '')) = ''
                                    THEN EXCLUDED.country_of_origin
                                    ELSE part_definitions.country_of_origin END,
           manufacture_year = CASE WHEN ($19::boolean AND NOT EXISTS (
                              SELECT 1 FROM part_offers live_offer
                               WHERE live_offer.definition_id = part_definitions.id
                                 AND live_offer.status = 'published'
                                 AND live_offer.expires_at > now())) AND part_definitions.manufacture_year IS NULL
                                   THEN EXCLUDED.manufacture_year
                                   ELSE part_definitions.manufacture_year END,
           guided_fields = CASE WHEN ($19::boolean AND NOT EXISTS (
                              SELECT 1 FROM part_offers live_offer
                               WHERE live_offer.definition_id = part_definitions.id
                                 AND live_offer.status = 'published'
                                 AND live_offer.expires_at > now()))
                                  AND coalesce(part_definitions.guided_fields, '{}'::jsonb) = '{}'::jsonb
                                THEN EXCLUDED.guided_fields ELSE part_definitions.guided_fields END,
           updated_at = now()
         RETURNING id, (xmax = 0) AS created`,
        [
          fingerprint,
          dto.partTypeCode,
          dto.marketName,
          dto.manufacturer,
          dto.partModel ?? null,
          dto.manufacturerNumber ?? null,
          dto.oemNumber ?? null,
          dto.alternateNumbers ?? [],
          dto.manufacturerNumber ? normalizePartNumber(dto.manufacturerNumber) : null,
          dto.oemNumber ? normalizePartNumber(dto.oemNumber) : null,
          dto.countryOfOrigin ?? null,
          dto.manufactureYear ?? null,
          dto.description ?? null,
          dto.notes ?? null,
          dto.otherFitments ?? null,
          JSON.stringify(dto.guidedFields ?? {}),
          Boolean(dto.noVisibleNumber),
          seller.id,
          seller.status === 'approved',
        ],
      );
      const definitionId = def.rows[0].id as string;
      /* Completeness ranks and displays the definition the buyer actually
         sees. When the fingerprint already exists, the stored definition
         (the first dealer's identity fields) is what shows, so a second
         dealer cannot buy ranking with richer identity fields that are
         discarded on conflict; only their own photos/sale data count. */
      let completeness = completenessScore(dto);
      if (!def.rows[0].created) {
        const stored = await client.query(
          `SELECT market_name, manufacturer, part_model, manufacturer_number,
                  oem_number, alternate_numbers, country_of_origin,
                  manufacture_year, description, notes, guided_fields,
                  created_by_seller_id,
                  ${qualifiedOtherFitmentsExpr('part_definitions.id', 'part_definitions.created_by_seller_id')}
                    AS creator_qualified
             FROM part_definitions WHERE id = $1`,
          [definitionId],
        );
        const d = stored.rows[0] as Record<string, unknown>;
        completeness = completenessScore({
          ...dto,
          marketName: String(d.market_name ?? ''),
          manufacturer: String(d.manufacturer ?? ''),
          partModel: (d.part_model as string | null) ?? null,
          manufacturerNumber: (d.manufacturer_number as string | null) ?? null,
          oemNumber: (d.oem_number as string | null) ?? null,
          alternateNumbers: (d.alternate_numbers as string[] | null) ?? [],
          countryOfOrigin: (d.country_of_origin as string | null) ?? null,
          manufactureYear: (d.manufacture_year as number | null) ?? null,
          /* Stored prose/guided fields earn completeness only when their
             creator is qualified (or is this seller): an unqualified
             first writer's guided fields must not buy this offer ranking
             while the public detail hides them. */
          description:
            d.creator_qualified || d.created_by_seller_id === seller.id
              ? ((d.description as string | null) ?? null)
              : null,
          notes:
            d.creator_qualified || d.created_by_seller_id === seller.id
              ? ((d.notes as string | null) ?? null)
              : null,
          guidedFields:
            d.creator_qualified || d.created_by_seller_id === seller.id
              ? ((d.guided_fields as Record<string, string> | null) ?? {})
              : {},
        });
      }
      for (const fit of dto.fitments) {
        await client.query(
          `WITH existing AS (
             SELECT id, trust_level FROM part_fitments
              WHERE definition_id = $1
                AND lower(btrim(car_brand)) = lower(btrim($2))
                AND lower(btrim(car_model)) = lower(btrim($3))
                AND year_from IS NOT DISTINCT FROM $4 AND year_to IS NOT DISTINCT FROM $5
                AND nullif(lower(btrim(engine)), '') IS NOT DISTINCT FROM nullif(lower(btrim($7)), '')
                AND nullif(lower(btrim(trim)), '') IS NOT DISTINCT FROM nullif(lower(btrim($8)), '')
                AND nullif(lower(btrim(generation)), '') IS NOT DISTINCT FROM nullif(lower(btrim($6)), '')
                AND nullif(lower(btrim(mounting_position)), '') IS NOT DISTINCT FROM nullif(lower(btrim($9)), '')
                AND is_exclusion = $10 AND NOT is_reference_only
              ORDER BY CASE trust_level WHEN 'oem' THEN 3 WHEN 'reviewed' THEN 2 ELSE 1 END DESC
              LIMIT 1
           ), updated AS (
             UPDATE part_fitments f
                /* An attributed source note is never overwritten: adopting
                   an unqualified documented claim transfers authorship
                   only, so the pending dealer's evidence stays attributed
                   to them while the approved re-declarer becomes author. */
                SET source_note = CASE WHEN $11::text IS NOT NULL AND btrim($11::text) <> ''
                                            AND ((f.source_note IS NULL OR btrim(f.source_note) = '')
                                                 OR f.created_by_user_id IS NULL
                                                 OR f.source_note_by_user_id IS NULL)
                                       THEN $11 ELSE f.source_note END,
                    source_note_by_user_id = CASE WHEN $11::text IS NOT NULL AND btrim($11::text) <> ''
                                            AND ((f.source_note IS NULL OR btrim(f.source_note) = '')
                                                 OR f.created_by_user_id IS NULL
                                                 OR f.source_note_by_user_id IS NULL)
                                                  THEN $13 ELSE f.source_note_by_user_id END,
                    /* Re-declaring an unqualified claim adopts it: the
                       claim becomes this dealer's own «غير مراجع»
                       declaration instead of staying a pending dealer's
                       write that completes nobody's gate. A qualified
                       claim keeps its author. */
                    created_by_user_id = CASE WHEN NOT ${qualifiedClaimExpr('f')}
                                              THEN $13
                                              ELSE COALESCE(f.created_by_user_id, $13) END,
                    updated_at = now()
               FROM existing e
              WHERE f.id = e.id AND e.trust_level = 'dealer_claim' AND $12::boolean
                /* Fill an empty source, or re-declare an unattributed legacy
                   claim (adopting its attribution); never overwrite another
                   dealer's attributed source note. With no source stated,
                   only an unqualified, unsourced claim is adopted. */
                AND ((($11::text IS NOT NULL AND btrim($11::text) <> '')
                      AND ((f.source_note IS NULL OR btrim(f.source_note) = '')
                           OR f.created_by_user_id IS NULL
                           OR f.source_note_by_user_id IS NULL
                           /* A documented but unqualified claim (a pending
                              dealer's write) is adoptable by an approved
                              re-declarer; without this it blocked that
                              dealer's approval gate forever, since the
                              stored check counts neither another's
                              unqualified claim nor a fresh row. */
                           OR NOT ${qualifiedClaimExpr('f')}))
                     /* No source of their own: an approved re-declarer
                        still adopts any unqualified claim, documented
                        or not — authorship moves, the pending dealer's
                        source note and its attribution stay (CASEs
                        above), and separation of duties at raise time
                        still reads source_note_by_user_id. Without this
                        the documented claim blocked approval forever. */
                     OR (($11::text IS NULL OR btrim($11::text) = '')
                         AND NOT ${qualifiedClaimExpr('f')}))
             RETURNING f.id
           )
           INSERT INTO part_fitments
             (definition_id, car_brand, car_model, year_from, year_to, generation,
              engine, trim, mounting_position, is_exclusion, trust_level,
              is_reference_only, source_note, created_by_user_id, source_note_by_user_id)
           SELECT $1,$2::varchar,$3::varchar,$4::smallint,$5::smallint,$6::varchar,$7::varchar,$8::varchar,$9::varchar,$10::boolean,'dealer_claim',false,CASE WHEN $12::boolean THEN NULLIF(btrim($11::text),'') ELSE NULL END,$13::uuid,CASE WHEN $12::boolean AND NULLIF(btrim($11::text),'') IS NOT NULL THEN $13::uuid ELSE NULL END
            WHERE NOT EXISTS (SELECT 1 FROM existing)`,
          [
            definitionId,
            fit.carBrand,
            fit.carModel,
            fit.yearFrom ?? null,
            fit.yearTo ?? null,
            fit.generation ?? null,
            fit.engine ?? null,
            fit.trim ?? null,
            fit.mountingPosition ??
              guidedMountingPosition(dto.partTypeCode, dto.guidedFields) ??
              null,
            Boolean(fit.isExclusion),
            fit.sourceNote?.trim() || null,
            seller.status === 'approved',
            userId,
          ],
        );
      }
      const offer = await client.query(
        `INSERT INTO part_offers
           (definition_id, seller_id, condition, quantity, price_amount, currency_code,
            city, pickup_available, delivery_available, delivery_note, warranty,
            contact_phone, contact_whatsapp, status, completeness, stricter_review,
            spam_score, spam_reasons)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         RETURNING id, status, completeness, stricter_review`,
        [
          definitionId,
          seller.id,
          dto.condition,
          dto.quantity ?? 1,
          dto.priceAmount,
          (dto.currencyCode ?? 'EGP').toUpperCase(),
          dto.city,
          dto.pickupAvailable ?? true,
          dto.deliveryAvailable ?? false,
          dto.deliveryNote ?? null,
          dto.warranty ?? null,
          dto.contactPhone,
          dto.contactWhatsapp ?? null,
          dto.saveAsDraft ? 'draft' : 'in_review',
          completeness,
          stricterReview,
          spam.score,
          JSON.stringify(spam.reasons),
        ],
      );
      for (const [i, photo] of dto.photos.entries()) {
        await client.query(
          `INSERT INTO part_offer_photos (offer_id, kind, url, sort_order) VALUES ($1,$2,$3,$4)`,
          [
            offer.rows[0].id,
            photo.kind,
            uploadedPhotoRef(photo.url)
              ? canonicalUploadedPhotoUrl(uploadedPhotoRef(photo.url)!)
              : photo.url,
            i,
          ],
        );
      }
      await client.query('COMMIT');
      return {
        ...offer.rows[0],
        definitionId,
        fingerprint,
        linkedToExistingDefinition: !def.rows[0].created,
        heldForReview: spam.held && !dto.saveAsDraft,
        spamReasons: spam.reasons,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async myOffers(userId: string) {
    const seller = await this.sellerFor(userId);
    const rows = await this.db.query(
      `SELECT o.id, o.status, o.condition, o.price_amount, o.currency_code, o.city,
              o.completeness, o.stricter_review, o.review_note, o.published_at,
              o.last_confirmed_at, o.expires_at, d.part_type_code, d.market_name,
              d.manufacturer, d.part_model, d.manufacturer_number, d.oem_number,
              d.alternate_numbers,
              COALESCE((SELECT json_agg(json_build_object('kind', ph.kind, 'url', ph.url)
                                        ORDER BY ph.sort_order)
                          FROM part_offer_photos ph WHERE ph.offer_id = o.id), '[]'::json) AS photos
         FROM part_offers o JOIN part_definitions d ON d.id = o.definition_id
        WHERE o.seller_id = $1 ORDER BY o.updated_at DESC`,
      [seller.id],
    );
    /* The market type name («بوجيهات») rides along so the dealer's own
       search finds an offer by the name buyers use, not only by the
       market_name the dealer happened to write. */
    return (rows as Record<string, unknown>[]).map((row) => {
      const type = partTypeByCode(String(row.part_type_code ?? ''));
      return {
        ...row,
        part_type_name_ar: type?.nameAr ?? null,
        part_type_name_en: type?.nameEn ?? null,
      };
    });
  }

  private async ownOffer(userId: string, offerId: string) {
    const seller = await this.sellerFor(userId);
    const rows = await this.db.query<{
      id: string;
      status: OfferStatus;
      definition_id: string;
      seller_id: string;
      expires_at: string | null;
      seller_status: string;
    }>(
      `SELECT o.id, o.status, o.definition_id, o.seller_id, o.expires_at,
              s.status AS seller_status
         FROM part_offers o JOIN sellers s ON s.id = o.seller_id
        WHERE o.id = $1 AND o.seller_id = $2`,
      [offerId, seller.id],
    );
    if (!rows[0]) throw new NotFoundException('offer not found');
    return rows[0];
  }

  /**
   * Re-run the full submission completeness check on stored data. A draft
   * may be incomplete by design; entering review and publishing may not.
   * A fitment counts as declared here when it is reviewed/OEM, this
   * seller's own claim (authored or source-documented by them), or a
   * qualified claim. Another dealer's unqualified «غير مراجع» write on
   * the shared definition — a pending dealer's draft claim — completes
   * nobody else's submission/approval gate: it is not shown as
   * confirmed, does not satisfy the buyer filter, and must not pass
   * this gate either.
   */
  private async storedSubmissionErrors(
    run: (sql: string, params: unknown[]) => Promise<Record<string, unknown>[]>,
    offerId: string,
  ): Promise<string[]> {
    const rows = await run(
      `SELECT o.condition, o.quantity, o.price_amount, o.city, o.contact_phone,
              d.part_type_code, d.market_name, d.manufacturer, d.part_model,
              d.manufacturer_number, d.oem_number, d.alternate_numbers,
              d.no_visible_number, d.guided_fields, d.created_by_seller_id,
              s.id AS seller_id,
              ${qualifiedOtherFitmentsExpr('d.id', 'd.created_by_seller_id')}
                AS creator_qualified,
              COALESCE((SELECT json_agg(json_build_object(
                          'carBrand', f.car_brand, 'carModel', f.car_model,
                          'yearFrom', f.year_from, 'yearTo', f.year_to,
                          'mountingPosition', f.mounting_position,
                          'isExclusion', f.is_exclusion))
                        FROM part_fitments f
                       WHERE f.definition_id = d.id AND NOT f.is_reference_only
                         AND btrim(f.car_brand) <> '' AND btrim(f.car_model) <> ''
                         AND (f.trust_level IN ('reviewed', 'oem')
                              OR f.created_by_user_id = s.user_id
                              OR f.source_note_by_user_id = s.user_id
                              OR ${qualifiedClaimExpr('f')})),
                       '[]'::json) AS fitments,
              COALESCE((SELECT json_agg(json_build_object('kind', ph.kind, 'url', ph.url)
                                        ORDER BY ph.sort_order)
                          FROM part_offer_photos ph WHERE ph.offer_id = o.id),
                       '[]'::json) AS photos
         FROM part_offers o JOIN part_definitions d ON d.id = o.definition_id
         JOIN sellers s ON s.id = o.seller_id
        WHERE o.id = $1`,
      [offerId],
    );
    const r = rows[0];
    if (!r) return ['offer not found'];
    const check = checkSubmission({
      partTypeCode: String(r.part_type_code ?? ''),
      marketName: r.market_name as string,
      manufacturer: r.manufacturer as string,
      partModel: r.part_model as string | null,
      manufacturerNumber: r.manufacturer_number as string | null,
      oemNumber: r.oem_number as string | null,
      alternateNumbers: (r.alternate_numbers as string[] | null) ?? [],
      noVisibleNumber: Boolean(r.no_visible_number),
      condition: r.condition as 'new' | 'used',
      quantity: r.quantity === null ? null : Number(r.quantity),
      priceAmount: r.price_amount === null ? null : Number(r.price_amount),
      city: r.city as string,
      contactPhone: r.contact_phone as string,
      /* Guided fields complete the approval gate only when their creator
         is qualified or is this seller — the same rule creation and the
         public detail apply. A hidden mounting position written by an
         unqualified first writer must not complete another's gate. */
      guidedFields:
        r.creator_qualified || r.created_by_seller_id === r.seller_id
          ? ((r.guided_fields as Record<string, string> | null) ?? {})
          : {},
      fitments: (r.fitments as unknown[] | null) ?? [],
      photos: (r.photos as { kind: string; url: string }[]) ?? [],
    } as Parameters<typeof checkSubmission>[0]);
    return check.errors;
  }

  /** Recompute completeness from stored data with today's qualification:
      guided fields hidden from the buyer (creator no longer qualified)
      must stop earning ranking points at approval/renewal, not keep the
      score frozen at creation. */
  private async storedCompleteness(
    run: (sql: string, params: unknown[]) => Promise<Record<string, unknown>[]>,
    offerId: string,
  ): Promise<number> {
    const rows = await run(
      `SELECT o.price_amount, o.city, o.warranty, o.contact_phone,
              d.part_type_code, d.market_name, d.manufacturer, d.part_model,
              d.manufacturer_number, d.oem_number, d.alternate_numbers,
              d.country_of_origin, d.manufacture_year, d.guided_fields,
              d.created_by_seller_id, s.id AS seller_id,
              ${qualifiedOtherFitmentsExpr('d.id', 'd.created_by_seller_id')}
                AS creator_qualified,
              COALESCE((SELECT json_agg(json_build_object('kind', ph.kind, 'url', ph.url)
                                        ORDER BY ph.sort_order)
                          FROM part_offer_photos ph WHERE ph.offer_id = o.id),
                       '[]'::json) AS photos
         FROM part_offers o JOIN part_definitions d ON d.id = o.definition_id
         JOIN sellers s ON s.id = o.seller_id
        WHERE o.id = $1`,
      [offerId],
    );
    const r = rows[0];
    if (!r) return 0;
    return completenessScore({
      partTypeCode: String(r.part_type_code ?? ''),
      marketName: r.market_name as string,
      manufacturer: r.manufacturer as string,
      partModel: r.part_model as string | null,
      manufacturerNumber: r.manufacturer_number as string | null,
      oemNumber: r.oem_number as string | null,
      alternateNumbers: (r.alternate_numbers as string[] | null) ?? [],
      countryOfOrigin: r.country_of_origin as string | null,
      manufactureYear: r.manufacture_year as number | null,
      guidedFields:
        r.creator_qualified || r.created_by_seller_id === r.seller_id
          ? ((r.guided_fields as Record<string, string> | null) ?? {})
          : {},
      photos: (r.photos as { kind: string; url: string }[]) ?? [],
      priceAmount: r.price_amount === null ? null : Number(r.price_amount),
      city: r.city as string,
      warranty: r.warranty as string | null,
      contactPhone: r.contact_phone as string,
    } as Parameters<typeof completenessScore>[0]);
  }

  async submitForReview(userId: string, offerId: string) {
    const gate = await this.moderation.gate(userId, 'offer');
    const offer = await this.ownOffer(userId, offerId);
    if (offer.seller_status === 'suspended')
      throw new ForbiddenException({
        code: 'DEALER_SUSPENDED',
        message: 'A suspended dealer cannot submit offers for review',
      });
    if (!canTransition(offer.status, 'in_review'))
      throw new BadRequestException(`cannot submit from ${offer.status}`);
    const errors = await this.storedSubmissionErrors(
      (sql, params) => this.db.query(sql, params),
      offerId,
    );
    if (errors.length) throw new BadRequestException({ code: 'INCOMPLETE_OFFER', errors });
    const def = await this.db.query<{ fingerprint: string; text: string }>(
      `SELECT fingerprint,
              market_name || ' ' || manufacturer || ' ' ||
              COALESCE(description, '') || ' ' || COALESCE(notes, '') AS text
         FROM part_definitions WHERE id = $1`,
      [offer.definition_id],
    );
    /* Same per-seller serialisation as creation: two drafts submitted in
       parallel must not both assess duplicates against a history that
       excludes the other. */
    return this.withSellerLock(offer.seller_id, async () => {
      const spam = def[0]
        ? await this.moderation.assessOffer(
            offer.seller_id,
            def[0].text,
            def[0].fingerprint,
            gate.warned,
            offerId,
          )
        : null;
      const rows = await this.db.query(
        `UPDATE part_offers
            SET status = 'in_review', updated_at = now(),
                stricter_review = stricter_review OR $2,
                spam_score = GREATEST(spam_score, $3),
                spam_reasons = CASE WHEN $3 >= spam_score THEN $4::jsonb ELSE spam_reasons END
          WHERE id = $1 AND status = $5 RETURNING id, status, stricter_review`,
        [
          offerId,
          Boolean(spam?.held) || offer.status === 'suspended',
          spam?.score ?? 0,
          JSON.stringify(spam?.reasons ?? []),
          offer.status,
        ],
      );
      if (!rows[0]) throw new BadRequestException('offer changed before it could be submitted');
      return { ...rows[0], heldForReview: Boolean(spam?.held), spamReasons: spam?.reasons ?? [] };
    });
  }

  /**
   * Availability confirmation («لسه متوفرة») restarts the 30-day clock.
   *
   * A published offer whose window has already passed is expired in every
   * way that matters — buyers stopped seeing it at `expires_at` — even if
   * the sweep has not stored that yet. Confirming must not resurrect it
   * without review, so it takes the expired path below.
   */
  async confirmAvailability(userId: string, offerId: string) {
    const offer = await this.ownOffer(userId, offerId);
    await this.moderation.gate(userId, 'offer');
    if (offer.seller_status !== 'approved')
      throw new ForbiddenException('dealer is not approved yet');
    const pastWindow =
      offer.status === 'published' &&
      offer.expires_at !== null &&
      new Date(offer.expires_at).getTime() <= Date.now();
    if (offer.status === 'expired' || pastWindow) {
      // An expired offer is reviewed again before it can live another 30 days.
      const rows = await this.db.query(
        `UPDATE part_offers SET status = 'in_review', updated_at = now()
          WHERE id = $1 AND status = $2 RETURNING id, status`,
        [offerId, offer.status],
      );
      if (!rows[0]) throw new BadRequestException('offer changed before availability confirmation');
      return { ...rows[0], note: 'expired offer sent back to review' };
    }
    if (offer.status !== 'published')
      throw new BadRequestException(`cannot confirm availability from ${offer.status}`);
    /* Renewal is continued publication: local-disk photos cannot stay live
       forever by confirming every 30 days while upload is hard-closed, and
       stored external links must still be public. */
    const photoRows = await this.db.query<{ url: string }>(
      `SELECT url FROM part_offer_photos WHERE offer_id = $1`,
      [offerId],
    );
    this.assertStoredPhotosAllowed(photoRows, userId, true);
    const incomplete = await this.storedSubmissionErrors(
      (sql, params) => this.db.query(sql, params),
      offerId,
    );
    if (incomplete.length) {
      const rows = await this.db.query(
        `UPDATE part_offers SET status = 'in_review', updated_at = now()
          WHERE id = $1 AND status = 'published' RETURNING id, status`,
        [offerId],
      );
      /* The offer changed under us (e.g. a reviewer suspended it between
         the completeness check and this update): claiming it was sent
         back to review would be a false success. */
      if (!rows[0])
        throw new ConflictException({
          code: 'OFFER_CHANGED',
          message: 'offer changed before availability could be confirmed',
        });
      return {
        ...rows[0],
        note: 'incomplete offer sent back to review before availability could be confirmed',
        errors: incomplete,
      };
    }
    const { lastConfirmedAt, expiresAt } = confirmAvailability();
    /* Renewal is continued publication, so the final write serialises
       against a parallel dealer suspension/penalty like approval does:
       offer row first (the order approval locks in — penalty-first here
       deadlocked against a parallel approval holding the offer row),
       then the penalty advisory lock, then the seller row, then re-read
       eligibility. Checking once at the top let a suspension committed
       mid-confirm still renew the offer for 30 days, live again after
       reinstatement with no fresh review. */
    return this.inTransaction(async (client) => {
      await client.query('SELECT id FROM part_offers WHERE id = $1 FOR UPDATE', [offerId]);
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `vision:user-penalty:${userId}`,
      ]);
      const gated = (
        await client.query<{ seller_status: string; seller_penalized: boolean }>(
          `SELECT s.status AS seller_status,
                  NOT ${noActiveSellerPenalty('s.user_id')} AS seller_penalized
             FROM sellers s WHERE s.id = $1 FOR UPDATE OF s`,
          [offer.seller_id],
        )
      ).rows[0];
      if (!gated || gated.seller_status !== 'approved')
        throw new ForbiddenException('dealer is not approved yet');
      if (gated.seller_penalized)
        throw new ForbiddenException({
          code: 'SELLER_PENALIZED',
          message: 'dealer is suspended or banned; availability cannot be confirmed',
        });
      const completeness = await this.storedCompleteness(
        async (sql, params) => (await client.query(sql, params)).rows,
        offerId,
      );
      const rows = (
        await client.query(
          `UPDATE part_offers SET last_confirmed_at = $2, expires_at = $3, completeness = $4, updated_at = now()
            WHERE id = $1 AND status = 'published' AND expires_at > now()
            RETURNING id, status, last_confirmed_at, expires_at`,
          [offerId, lastConfirmedAt, expiresAt, completeness],
        )
      ).rows;
      if (!rows[0])
        throw new BadRequestException('offer expired before availability could be confirmed');
      return rows[0];
    });
  }

  /** «اتباعت»: terminal, quantity zeroed, out of search immediately. */
  async markSold(userId: string, offerId: string) {
    const offer = await this.ownOffer(userId, offerId);
    if (!canTransition(offer.status, 'sold'))
      throw new BadRequestException(`cannot mark sold from ${offer.status}`);
    const rows = await this.db.query(
      `UPDATE part_offers SET status = 'sold', sold_at = now(), quantity = 0, updated_at = now()
        WHERE id = $1 AND status = $2 RETURNING id, status, sold_at`,
      [offerId, offer.status],
    );
    if (!rows[0]) throw new BadRequestException('offer changed before it could be marked sold');
    return rows[0];
  }

  /**
   * Admin offers queue (واجهة إدارة قطع), stricter-review (no visible
   * number) first. Defaults to the in-review queue; `status` widens it to
   * any offer state (or `all`) and `trust` filters by the explicit
   * compatibility trust — the strongest non-reference fitment claim, the
   * same derivation buyer search ranks by. Trust is reported, never raised
   * here: only a review decision changes it.
   */
  async reviewQueue(q: ReviewQueueQueryDto = {}) {
    const status = q.status === 'all' ? null : (q.status ?? 'in_review');
    const trustRank = q.trust === 'oem' ? 3 : q.trust === 'reviewed' ? 2 : q.trust ? 1 : null;
    const trustExpr = trustRankExpr('d.id', '', '', false);
    const rows = await this.db.query(
      `SELECT o.id, o.status, o.condition, o.quantity, o.price_amount, o.currency_code,
              o.city, o.completeness, o.stricter_review, o.spam_score, o.spam_reasons,
              o.review_note, o.reviewed_at,
              o.published_at, o.expires_at, o.created_at,
              d.id AS definition_id, d.part_type_code, d.market_name,
              d.manufacturer, d.part_model, d.manufacturer_number, d.oem_number,
              d.no_visible_number, s.id AS dealer_id, s.slug AS dealer_slug,
              s.display_name AS dealer_name, s.status AS dealer_status,
              ${trustExpr} AS trust_rank,
              (SELECT count(*) FROM part_offer_photos ph WHERE ph.offer_id = o.id) AS photo_count,
              ((SELECT count(*) FROM part_fitments f
                WHERE f.definition_id = d.id AND NOT f.is_reference_only
                  AND f.trust_level = 'dealer_claim')
               + CASE WHEN NULLIF(btrim(COALESCE(d.other_fitments, '')), '') IS NULL
                      THEN 0 ELSE 1 END)
                AS unreviewed_fitment_count,
              (SELECT count(*) FROM part_fitments f
                WHERE f.definition_id = d.id AND NOT f.is_reference_only
                  AND f.trust_level = 'dealer_claim'
                  AND f.source_note IS NOT NULL AND btrim(f.source_note) <> ''
                  AND f.created_by_user_id IS NOT NULL
                  AND f.source_note_by_user_id IS NOT NULL)
                AS documented_unreviewed_fitment_count,
              COALESCE((SELECT json_agg(json_build_object('kind', ph.kind, 'url', ph.url)
                                        ORDER BY ph.sort_order)
                          FROM part_offer_photos ph WHERE ph.offer_id = o.id), '[]'::json) AS photos
         FROM part_offers o
         JOIN part_definitions d ON d.id = o.definition_id
         JOIN sellers s ON s.id = o.seller_id
        WHERE ($1::text IS NULL OR o.status = $1)
          AND ($2::int IS NULL OR ${trustExpr} = $2)
        ORDER BY o.stricter_review DESC, o.created_at ASC`,
      [status, trustRank],
    );
    return rows.map((r: Record<string, unknown>) => ({
      ...r,
      trustLevel:
        r.trust_rank === 3
          ? 'oem'
          : r.trust_rank === 2
            ? 'reviewed'
            : r.trust_rank === 1
              ? 'dealer_claim'
              : 'none',
    }));
  }

  /** One offer for the admin, whatever its state (buyer detail is published-only). */
  async adminOfferDetail(id: string) {
    const offers = await this.db.query(
      `SELECT o.id, o.definition_id, o.seller_id, o.condition, o.quantity, o.price_amount,
              o.currency_code, o.city, o.pickup_available, o.delivery_available,
              o.delivery_note, o.warranty, o.contact_phone, o.contact_whatsapp,
              o.status, o.completeness, o.stricter_review, o.review_note,
              o.reviewed_by, o.reviewed_at, o.published_at, o.last_confirmed_at,
              o.expires_at, o.sold_at, o.created_at, o.updated_at,
              o.spam_score, o.spam_reasons,
              d.part_type_code, d.market_name, d.manufacturer, d.part_model,
              d.manufacturer_number, d.oem_number, d.alternate_numbers,
              d.country_of_origin, d.manufacture_year, d.description, d.notes,
              d.other_fitments, d.guided_fields, d.no_visible_number, d.fingerprint,
              s.id AS dealer_id, s.slug AS dealer_slug, s.display_name AS dealer_name,
              s.status AS dealer_status, s.city AS dealer_city,
              s.phone AS dealer_phone, s.whatsapp AS dealer_whatsapp
         FROM part_offers o
         JOIN part_definitions d ON d.id = o.definition_id
         JOIN sellers s ON s.id = o.seller_id
        WHERE o.id = $1`,
      [id],
    );
    const offer = offers[0] as Record<string, unknown> | undefined;
    if (!offer) throw new NotFoundException('offer not found');
    offer.guided_fields = normalizeGuidedFields(
      String(offer.part_type_code ?? ''),
      (offer.guided_fields as Record<string, string> | null) ?? {},
    ).values;
    const [fitments, photos] = await Promise.all([
      this.db.query(
        `SELECT id, car_brand, car_model, year_from, year_to, generation, engine, trim,
                mounting_position, is_exclusion, trust_level, source_note,
                created_by_user_id, source_note_by_user_id
           FROM part_fitments
          WHERE definition_id = $1 AND NOT is_reference_only
          ORDER BY is_exclusion, car_brand, car_model`,
        [offer.definition_id],
      ),
      this.db.query(
        `SELECT kind, url, sort_order FROM part_offer_photos
          WHERE offer_id = $1 ORDER BY sort_order`,
        [id],
      ),
    ]);
    return { offer, fitments, photos };
  }

  /** The parts decisions recorded for one offer (audit_logs, newest first). */
  async offerAudit(id: string) {
    const offers = await this.db.query(`SELECT id FROM part_offers WHERE id = $1`, [id]);
    if (!offers[0]) throw new NotFoundException('offer not found');
    return this.db.query(
      `SELECT id, actor_user_id, action, changes, created_at
         FROM audit_logs
        WHERE entity_type = 'part_offers' AND entity_id = $1
        ORDER BY created_at DESC, id DESC
        LIMIT 50`,
      [id],
    );
  }

  /**
   * Parts decisions are audited like admin/moderation decisions: the status
   * change and its `audit_logs` row commit in one transaction, so a decision
   * can never land without its record (or the record without the decision).
   */
  private async audit(
    client: PoolClient,
    actor: string,
    action: string,
    entityType: string,
    entityId: string,
    changes: Record<string, unknown>,
  ): Promise<void> {
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, changes)
       VALUES ($1,$2,$3,$4,$5)`,
      [actor, action, entityType, entityId, JSON.stringify(changes)],
    );
  }

  private async inTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const out = await fn(client);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  async review(reviewerId: string, offerId: string, dto: ReviewOfferDto) {
    // A rejection/suspension without a reason leaves the dealer guessing and
    // the audit row empty; approving may carry an optional note.
    if (dto.action !== 'approve' && !dto.note?.trim())
      throw new BadRequestException('a reason is required to reject or suspend an offer');
    return this.inTransaction(async (client) => {
      const rows = (
        await client.query<{
          status: OfferStatus;
          definition_id: string;
          seller_status: string;
          seller_user_id: string;
          seller_penalized: boolean;
          oem_number: string | null;
        }>(
          `SELECT o.status, o.definition_id, s.status AS seller_status,
                  s.user_id AS seller_user_id,
                  NOT ${noActiveSellerPenalty('s.user_id')} AS seller_penalized,
                  d.oem_number
             FROM part_offers o
             JOIN sellers s ON s.id = o.seller_id
             JOIN part_definitions d ON d.id = o.definition_id
            WHERE o.id = $1
            FOR UPDATE OF o`,
          [offerId],
        )
      ).rows;
      const offer = rows[0];
      if (!offer) throw new NotFoundException('offer not found');
      /* Separation of duties: nobody reviews their own dealer offer. */
      if (offer.seller_user_id === reviewerId)
        throw new ForbiddenException({
          code: 'SELF_REVIEW',
          message: 'a reviewer cannot review their own offer',
        });
      if (dto.action === 'approve') {
        if (!canTransition(offer.status, 'published'))
          throw new BadRequestException(`cannot publish from ${offer.status}`);
        /* Serialise approval against a parallel dealer suspension and
           penalty: lock the seller row reviewDealer locks, take the
           penalty advisory lock createPenalty takes, and lock the
           definition so a parallel fitment raise cannot slip past the
           seller-raised check below. Then re-read the gated state —
           the first read raced those writes and could publish an
           offer that only becomes live after reinstatement/expiry,
           with no fresh approval. */
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
          `vision:user-penalty:${offer.seller_user_id}`,
        ]);
        const gated = (
          await client.query<{ seller_status: string; seller_penalized: boolean }>(
            `SELECT s.status AS seller_status,
                    NOT ${noActiveSellerPenalty('s.user_id')} AS seller_penalized
               FROM sellers s
               JOIN part_definitions d ON d.id = $2
              WHERE s.user_id = $1::uuid
              FOR UPDATE OF s, d`,
            [offer.seller_user_id, offer.definition_id],
          )
        ).rows[0];
        if (gated) {
          offer.seller_status = gated.seller_status;
          offer.seller_penalized = gated.seller_penalized;
        }
        if (offer.seller_status !== 'approved')
          throw new ForbiddenException('dealer is not approved yet');
        if (offer.seller_penalized)
          throw new ForbiddenException({
            code: 'SELLER_PENALIZED',
            message: 'dealer is suspended or banned; the offer cannot be approved',
          });
        /* Separation of duties at publication: fitments this seller
           raised to reviewed/OEM while acting as reviewer must not
           badge their own offer, however the raise and the offer were
           sequenced. Another reviewer approving does not cure it. */
        const selfRaised = (
          await client.query(
            `SELECT 1 FROM part_fitments
              WHERE definition_id = $1 AND trust_level IN ('reviewed', 'oem')
                AND reviewed_by = $2::uuid LIMIT 1`,
            [offer.definition_id, offer.seller_user_id],
          )
        ).rows;
        if (selfRaised.length > 0)
          throw new ForbiddenException({
            code: 'SELF_REVIEW',
            message:
              'the seller raised this part’s fitment trust as a reviewer; it cannot badge their own offer',
          });
        const incomplete = await this.storedSubmissionErrors(
          async (sql, params) => (await client.query(sql, params)).rows,
          offerId,
        );
        if (incomplete.length)
          throw new BadRequestException({ code: 'INCOMPLETE_OFFER', errors: incomplete });
        /* External photo links are verified before display: approving an
           offer that carries external (non-uploaded) photo URLs requires
           the reviewer to confirm they checked every link. Uploaded local
           photos were magic-byte checked at upload and need no such check. */
        const photoRows = (
          await client.query<{ url: string }>(
            `SELECT url FROM part_offer_photos WHERE offer_id = $1`,
            [offerId],
          )
        ).rows;
        const uploadedPhotoCount = this.assertStoredPhotosAllowed(
          photoRows,
          offer.seller_user_id,
          true,
        );
        const externalPhotoCount = photoRows.length - uploadedPhotoCount;
        if (externalPhotoCount > 0 && !dto.externalPhotosChecked) {
          throw new BadRequestException({
            code: 'EXTERNAL_PHOTOS_UNVERIFIED',
            message:
              'external photo links must be verified before approval (externalPhotosChecked)',
          });
        }
        /* A source note is evidence to inspect, not a self-approving stamp.
           Approval raises only exact fitment IDs the reviewer selected;
           unselected documented/undocumented claims remain «غير مراجع».
           OEM is a separately selected subset and also needs the part's
           OEM number checked. Invalid or foreign IDs fail closed. */
        const reviewedFitmentIds = [...new Set(dto.reviewedFitmentIds ?? [])];
        const oemFitmentIds = [...new Set(dto.oemFitmentIds ?? [])];
        if (oemFitmentIds.some((id) => !reviewedFitmentIds.includes(id))) {
          throw new BadRequestException({
            code: 'FITMENTS_UNVERIFIED',
            message: 'OEM fitments must also be selected as reviewed fitments',
          });
        }
        if (oemFitmentIds.length > 0 && (!dto.oemChecked || !offer.oem_number)) {
          throw new BadRequestException({
            code: 'FITMENTS_UNVERIFIED',
            message: 'OEM fitments require the OEM number to be checked on the part (oemChecked)',
          });
        }
        if (reviewedFitmentIds.length > 0) {
          /* Conflict of interest on the shared definition: raising a
             claim lifts the trust badge and buyer-filter eligibility of
             EVERY live offer on the definition, including the reviewer's
             own dealer offer. A reviewer who sells this same part may
             approve the offer, but may not raise its fitments. */
          const ownOffer = (
            await client.query<{ id: string }>(
              `SELECT o.id FROM part_offers o
                 JOIN sellers s ON s.id = o.seller_id
                WHERE o.definition_id = $1 AND s.user_id = $2::uuid
                /* Any status: a draft or expired own offer can be
                   submitted after the raise and would inherit the badge
                   the reviewer awarded. */
                LIMIT 1`,
              [offer.definition_id, reviewerId],
            )
          ).rows;
          if (ownOffer.length > 0)
            throw new ForbiddenException({
              code: 'SELF_REVIEW',
              message:
                'a reviewer who sells this part cannot raise its fitment trust; another reviewer must',
            });
          const eligible = (
            await client.query<{ id: string }>(
              `SELECT id FROM part_fitments
                WHERE definition_id = $1 AND id = ANY($2::uuid[])
                  AND NOT is_reference_only
                  AND trust_level = 'dealer_claim'
                  AND source_note IS NOT NULL AND btrim(source_note) <> ''
                  /* Separation of duties on the shared definition: the
                     reviewer cannot raise a claim they declared or whose
                     source note they wrote, and unattributed legacy claims
                     wait for re-declaration by another dealer. */
                  AND created_by_user_id IS NOT NULL
                  AND created_by_user_id <> $4::uuid
                  AND source_note_by_user_id IS NOT NULL
                  AND source_note_by_user_id <> $4::uuid
                  AND (NOT is_exclusion OR NOT (id = ANY($3::uuid[])))`,
              [offer.definition_id, reviewedFitmentIds, oemFitmentIds, reviewerId],
            )
          ).rows;
          if (eligible.length !== reviewedFitmentIds.length) {
            throw new BadRequestException({
              code: 'FITMENTS_UNVERIFIED',
              message:
                'selected fitments must be source-documented unreviewed claims on this part definition',
            });
          }
        }
        const now = new Date();
        const completeness = await this.storedCompleteness(
          async (sql, params) => (await client.query(sql, params)).rows,
          offerId,
        );
        const updated = (
          await client.query(
            `UPDATE part_offers
                SET status = 'published', published_at = $2, last_confirmed_at = $2,
                    expires_at = $3, reviewed_by = $4, reviewed_at = $2,
                    review_note = $5, completeness = $6, updated_at = now()
              WHERE id = $1 RETURNING id, status, published_at, expires_at`,
            [offerId, now, offerExpiresAt(now), reviewerId, dto.note ?? null, completeness],
          )
        ).rows;
        /* Raise exactly the selected claims. OEM-selected rows get OEM;
           other selected rows get reviewed. No source-note-only blanket
           upgrade remains. */
        const reviewedOnlyIds = reviewedFitmentIds.filter((id) => !oemFitmentIds.includes(id));
        let upgradedCount = 0;
        if (reviewedOnlyIds.length > 0) {
          const upgraded = await client.query(
            `UPDATE part_fitments
                SET trust_level = 'reviewed', reviewed_by = $3,
                    reviewed_at = now(), updated_at = now()
              WHERE definition_id = $1 AND id = ANY($2::uuid[])
                AND NOT is_reference_only
                AND trust_level = 'dealer_claim'
                AND source_note IS NOT NULL AND btrim(source_note) <> ''
                AND created_by_user_id IS NOT NULL AND created_by_user_id <> $3::uuid
                AND source_note_by_user_id IS NOT NULL AND source_note_by_user_id <> $3::uuid`,
            [offer.definition_id, reviewedOnlyIds, reviewerId],
          );
          upgradedCount += upgraded.rowCount ?? 0;
        }
        if (oemFitmentIds.length > 0) {
          const upgraded = await client.query(
            `UPDATE part_fitments
                SET trust_level = 'oem', reviewed_by = $3,
                    reviewed_at = now(), updated_at = now()
              WHERE definition_id = $1 AND id = ANY($2::uuid[])
                AND NOT is_reference_only AND NOT is_exclusion
                AND trust_level = 'dealer_claim'
                AND source_note IS NOT NULL AND btrim(source_note) <> ''
                AND created_by_user_id IS NOT NULL AND created_by_user_id <> $3::uuid
                AND source_note_by_user_id IS NOT NULL AND source_note_by_user_id <> $3::uuid`,
            [offer.definition_id, oemFitmentIds, reviewerId],
          );
          upgradedCount += upgraded.rowCount ?? 0;
        }
        if (upgradedCount !== reviewedFitmentIds.length) {
          throw new BadRequestException({
            code: 'FITMENTS_UNVERIFIED',
            message: 'selected fitments changed before they could be reviewed',
          });
        }
        const leftUnreviewed = (
          await client.query<{ n: string }>(
            `SELECT count(*) AS n FROM part_fitments
              WHERE definition_id = $1 AND NOT is_reference_only
                AND trust_level = 'dealer_claim'`,
            [offer.definition_id],
          )
        ).rows[0];
        await this.audit(client, reviewerId, 'parts.offer.approve', 'part_offers', offerId, {
          before: offer.status,
          after: 'published',
          definition_id: offer.definition_id,
          trust_level:
            oemFitmentIds.length > 0
              ? 'oem'
              : reviewedFitmentIds.length > 0
                ? 'reviewed'
                : 'dealer_claim',
          fitments_upgraded: upgradedCount,
          reviewed_fitment_ids: reviewedFitmentIds,
          oem_fitment_ids: oemFitmentIds,
          fitments_left_unreviewed: Number(leftUnreviewed?.n ?? 0),
          oem_checked: Boolean(dto.oemChecked),
          fitments_checked: reviewedFitmentIds.length > 0,
          external_photos_checked: Boolean(dto.externalPhotosChecked),
          external_photo_count: externalPhotoCount,
          note: dto.note ?? null,
        });
        return updated[0];
      }
      const next: OfferStatus = dto.action === 'reject' ? 'draft' : 'suspended';
      if (!canTransition(offer.status, next))
        throw new BadRequestException(`cannot move from ${offer.status} to ${next}`);
      const updated = (
        await client.query(
          `UPDATE part_offers SET status = $2, review_note = $3, reviewed_by = $4,
                  reviewed_at = now(), updated_at = now()
            WHERE id = $1 RETURNING id, status, review_note`,
          [offerId, next, dto.note ?? null, reviewerId],
        )
      ).rows;
      await this.audit(
        client,
        reviewerId,
        dto.action === 'reject' ? 'parts.offer.reject' : 'parts.offer.suspend',
        'part_offers',
        offerId,
        {
          before: offer.status,
          after: next,
          definition_id: offer.definition_id,
          note: dto.note ?? null,
        },
      );
      return updated[0];
    });
  }

  /** Dealers awaiting approval, plus suspended dealers awaiting a
   *  reinstate decision (admin). */
  async dealerQueue() {
    return this.db.query(
      `SELECT s.id, s.slug, s.display_name, s.city, s.phone, s.whatsapp, s.status,
              s.description, s.address,
              s.created_at,
              (SELECT up.level FROM user_penalties up
                WHERE up.user_id = s.user_id
                  AND up.level IN ('suspend', 'ban')
                  AND up.revoked_at IS NULL
                  AND up.starts_at <= now()
                  AND (up.expires_at IS NULL OR up.expires_at > now())
                ORDER BY CASE up.level WHEN 'ban' THEN 0 ELSE 1 END
                LIMIT 1) AS active_penalty_level
         FROM sellers s WHERE s.status IN ('pending', 'suspended')
         ORDER BY CASE s.status WHEN 'pending' THEN 0 ELSE 1 END, s.created_at ASC`,
    );
  }

  async reviewDealer(
    reviewerId: string,
    dealerId: string,
    action: 'approve' | 'suspend' | 'reinstate',
  ) {
    return this.inTransaction(async (client) => {
      /* Serialise against a parallel penalty creation: read the owner
         unlocked, take the penalty advisory lock createPenalty takes,
         then lock the seller row and re-read the gated state. Locking
         the seller first read active_penalty=false while a suspend/ban
         committed mid-approval, silently approving the dealer for the
         moment the penalty expires. */
      const owner = (
        await client.query<{ user_id: string }>('SELECT user_id FROM sellers WHERE id = $1', [
          dealerId,
        ])
      ).rows[0];
      if (!owner) throw new NotFoundException('dealer not found');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `vision:user-penalty:${owner.user_id}`,
      ]);
      const cur = (
        await client.query<{ status: string; user_id: string; active_penalty: boolean }>(
          `SELECT status, user_id,
                  EXISTS (SELECT 1 FROM user_penalties up
                           WHERE up.user_id = sellers.user_id
                             AND up.level IN ('suspend', 'ban')
                             AND up.revoked_at IS NULL
                             AND up.starts_at <= now()
                             AND (up.expires_at IS NULL OR up.expires_at > now()))
                    AS active_penalty
             FROM sellers WHERE id = $1 FOR UPDATE`,
          [dealerId],
        )
      ).rows;
      if (!cur[0]) throw new NotFoundException('dealer not found');
      if (cur[0].user_id === reviewerId)
        throw new ForbiddenException({
          code: 'SELF_REVIEW',
          message: 'a reviewer cannot review their own dealer profile',
        });
      /* Approving during a live suspend/ban would silently turn the dealer
         into an approved seller the moment the penalty expires, with no
         fresh review. Suspension stays available. */
      if (action === 'approve' && cur[0].active_penalty)
        throw new ForbiddenException({
          code: 'DEALER_PENALIZED',
          message: 'a dealer under an active suspend/ban penalty cannot be approved',
        });
      /* Approval is the pending -> approved transition only. Re-approving
         a suspended dealer through this endpoint would silently lift a
         suspension with no reason on record; that needs its own audited
         transition. Suspension likewise only from a live state. */
      if (action === 'approve' && cur[0].status !== 'pending')
        throw new BadRequestException({
          code: 'INVALID_TRANSITION',
          message: `cannot approve a dealer in state ${cur[0].status}`,
        });
      if (action === 'suspend' && !['pending', 'approved'].includes(cur[0].status))
        throw new BadRequestException({
          code: 'INVALID_TRANSITION',
          message: `cannot suspend a dealer in state ${cur[0].status}`,
        });
      /* A mistaken suspension was terminal: no path led back. Reinstate
         returns the dealer to pending for a fresh review — never
         straight to approved — and approval still refuses while a
         suspend/ban penalty is live. */
      if (action === 'reinstate' && cur[0].status !== 'suspended')
        throw new BadRequestException({
          code: 'INVALID_TRANSITION',
          message: `cannot reinstate a dealer in state ${cur[0].status}`,
        });
      const next =
        action === 'approve' ? 'approved' : action === 'reinstate' ? 'pending' : 'suspended';
      const rows = (
        await client.query(
          `UPDATE sellers
              SET status = $2,
                  approved_at = CASE
                    WHEN $2::varchar = 'approved' THEN now()
                    WHEN $2::varchar = 'pending' THEN NULL
                    ELSE approved_at END,
                  updated_at = now()
            WHERE id = $1 RETURNING id, slug, display_name, status`,
          [dealerId, next],
        )
      ).rows;
      await this.audit(
        client,
        reviewerId,
        action === 'approve'
          ? 'parts.dealer.approve'
          : action === 'reinstate'
            ? 'parts.dealer.reinstate'
            : 'parts.dealer.suspend',
        'sellers',
        dealerId,
        { before: cur[0].status, after: next },
      );
      return rows[0];
    });
  }

  /**
   * Sweep published offers past their 30 days into `expired`, which removes
   * them from the dealer's live list state (buyer reads already exclude them
   * by `expires_at`). Run on a schedule by PartsExpiryScheduler; the admin
   * endpoint stays as a manual trigger. Idempotent.
   */
  async expireStale() {
    const rows = await this.db.query<{ id: string }>(
      `UPDATE part_offers SET status = 'expired', updated_at = now()
        WHERE status = 'published' AND expires_at <= now() RETURNING id`,
    );
    return { expired: rows.length };
  }
}
