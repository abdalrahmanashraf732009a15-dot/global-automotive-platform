/**
 * Decision 1 as code: the six sentences the owner wrote, in a form the importer and any
 * service can call before it writes anything.
 *
 * The database enforces the same rule (migration 0021: publishers, spec_source_claims and
 * the two triggers). This module is not a second copy of the truth; it is the answer a
 * caller needs before it writes, so a refusal names the rule instead of arriving as a
 * constraint violation, and so the decisions are testable without a database. Where the two
 * could disagree, the database wins: 0021 refuses what this module would refuse, and the
 * tests beside both of them check the same six sentences.
 *
 * The owner's wording, and the function that answers it:
 *   1 manufacturer or its official distributor in a market = one publisher, when both
 *     belong to the same entity or group     -> publisherProblem(), independentPublishers()
 *   2 the second source must be genuinely independent     -> independentPublishers()
 *   3 a government body or accredited database may be the independent source, provided the
 *     entity and the terms are documented     -> publisherProblem()
 *   4 data is not confirmed until two independent sources agree  -> confirmRefusal()
 *   5 without two independent sources the value stays in an incomplete-verification state
 *     and is never presented as confirmed     -> verificationStateOf(), presentedAs()
 *   6 every value keeps its source, reference URL, market, date accessed and state
 *     -> ClaimRecord below, and spec_source_claims in 0021
 */

export type ClaimAgreement = 'agrees' | 'disagrees' | 'unclear';

/** One recorded claim: what one publisher said about one value. */
export type Claim = {
  publisherKey: string;
  /** The entity or group the publisher belongs to. This, not publisherKey, is what
   *  independence is counted on (rule 1). */
  publisherGroupKey: string;
  agreement: ClaimAgreement;
};

export type VerificationState = 'unverified' | 'incomplete' | 'conflicting' | 'confirmed';

export type Refusal = { reasonCode: string; reason: string };

/** Rule 6 in one type: the five things every value keeps. A claim without all five is not a
 *  record, and the database refuses it (spec_source_claims NOT NULL, plus the trigger). */
export type ClaimRecord = {
  sourceName: string;
  referenceUrl: string;
  marketCode: string;
  /** ISO date the source was accessed. */
  dateAccessed: string;
  state: VerificationState;
};

/** Rules 1 and 2: the distinct publishers that agree, counted by group, never by page,
 *  host or claim. A manufacturer and its official distributor share a group, so they are
 *  one entry here. */
export function independentPublishers(claims: readonly Claim[]): string[] {
  const groups = new Set<string>();
  for (const claim of claims) {
    if (claim.agreement !== 'agrees') continue;
    const group = claim.publisherGroupKey.trim();
    if (group) groups.add(group);
  }
  return [...groups].sort();
}

/** Rule 4 and rule 5: the state the evidence supports. Same order as the SQL trigger:
 *  a disagreement first, then two agreeing publishers, then one, then nothing. */
export function verificationStateOf(claims: readonly Claim[]): VerificationState {
  if (claims.some((claim) => claim.agreement === 'disagrees')) return 'conflicting';
  const publishers = independentPublishers(claims).length;
  if (publishers >= 2) return 'confirmed';
  if (publishers === 1) return 'incomplete';
  return 'unverified';
}

/** Rule 4: why this value may not be confirmed, or null when it may. Two independent
 *  publishers must agree and no source may disagree or be unclear. */
export function confirmRefusal(claims: readonly Claim[]): Refusal | null {
  const publishers = independentPublishers(claims);
  const others = claims.filter((claim) => claim.agreement !== 'agrees');
  if (publishers.length < 2) {
    return {
      reasonCode: 'not_two_independent_publishers',
      reason: `${publishers.length} independent publisher(s) agree with this value; decision 1 requires two independent publishers to agree`,
    };
  }
  if (others.length > 0) {
    return {
      reasonCode: 'sources_disagree',
      reason: `${others.length} claim(s) disagree or are unclear, so the value is not confirmed even with two agreeing publishers`,
    };
  }
  return null;
}

/** Rule 5, at the door a page reads through: a state is presented as confirmed only when it
 *  is 'confirmed'. Everything else is shown as what it is. */
export function presentedAs(state: VerificationState): 'confirmed' | 'unconfirmed' {
  return state === 'confirmed' ? 'confirmed' : 'unconfirmed';
}

/** What a caller may write for a value it has one source for. It is 'unverified' with the
 *  'incomplete' state, never 'verified': a single source is not a confirmation. Kept as a
 *  function so the importer cannot hard-code the answer and drift from the rule. */
export function importedValueVerification(claims: readonly Claim[]): {
  verificationStatus: 'verified' | 'unverified';
  state: VerificationState;
} {
  const state = verificationStateOf(claims);
  return { verificationStatus: state === 'confirmed' ? 'verified' : 'unverified', state };
}

export type PublisherKind =
  | 'manufacturer'
  | 'official_distributor'
  | 'government_body'
  | 'accredited_database'
  | 'independent_publisher';

/** The fields the publisher registry needs, mirrored from 0021's publishers table. */
export type PublisherRegistration = {
  key: string;
  name: string;
  kind: PublisherKind;
  /** The entity or group. Two publishers in one group are one publisher (rule 1). */
  groupKey: string;
  /** An official distributor names the manufacturer it distributes for. */
  manufacturerKey?: string | null;
  legalName?: string | null;
  termsUrl?: string | null;
  termsSummary?: string | null;
  termsCheckedAt?: string | null;
};

const SLUG = /^[a-z0-9][a-z0-9._-]*$/;

/** Rules 1 and 3 for one publisher, checked before it is registered. Returns the first
 *  problem, or null. `known` is the registry it is being added to, keyed by publisher key. */
export function publisherProblem(
  publisher: PublisherRegistration,
  known: ReadonlyMap<string, PublisherRegistration>,
): Refusal | null {
  const key = publisher.key.trim().toLowerCase();
  const group = publisher.groupKey.trim().toLowerCase();
  if (!SLUG.test(key)) {
    return {
      reasonCode: 'publisher_key_invalid',
      reason: `"${publisher.key}" is not a publisher key (lowercase letters, digits, dot, dash, underscore)`,
    };
  }
  if (!SLUG.test(group)) {
    return {
      reasonCode: 'publisher_group_invalid',
      reason: `"${publisher.groupKey}" is not a group key (lowercase letters, digits, dot, dash, underscore)`,
    };
  }
  if (!publisher.name.trim()) {
    return { reasonCode: 'publisher_name_missing', reason: `publisher "${key}" has no name` };
  }

  // Rule 1: a distributor and its manufacturer are one publisher, so they share one group.
  if (publisher.kind === 'official_distributor') {
    const manufacturerKey = (publisher.manufacturerKey ?? '').trim().toLowerCase();
    if (!manufacturerKey) {
      return {
        reasonCode: 'distributor_without_manufacturer',
        reason: `publisher "${key}" is an official distributor and must name the manufacturer it distributes for`,
      };
    }
    const manufacturer = known.get(manufacturerKey);
    if (!manufacturer) {
      return {
        reasonCode: 'distributor_manufacturer_unknown',
        reason: `publisher "${key}" names "${manufacturerKey}" as its manufacturer, which is not in the registry`,
      };
    }
    if (manufacturer.kind !== 'manufacturer') {
      return {
        reasonCode: 'distributor_manufacturer_not_a_manufacturer',
        reason: `publisher "${key}" names "${manufacturerKey}" as its manufacturer, but that publisher is a ${manufacturer.kind}`,
      };
    }
    if (manufacturer.groupKey.trim().toLowerCase() !== group) {
      return {
        reasonCode: 'distributor_group_differs',
        reason: `publisher "${key}" is in group "${group}" but its manufacturer "${manufacturerKey}" is in group "${manufacturer.groupKey}": a distributor and its manufacturer count as one publisher, so they share one group`,
      };
    }
  }

  // Rule 3: a government body or an accredited database may stand in as the independent
  // source only when the entity and the terms under which its data may be used are
  // documented. Sharing a manufacturer's group would make it not independent.
  if (publisher.kind === 'government_body' || publisher.kind === 'accredited_database') {
    if (!(publisher.legalName ?? '').trim()) {
      return {
        reasonCode: 'publisher_entity_not_documented',
        reason: `publisher "${key}" is a ${publisher.kind} and cannot be used as an independent source until the entity is documented (legal name)`,
      };
    }
    if (
      !(publisher.termsUrl ?? '').trim() ||
      !(publisher.termsSummary ?? '').trim() ||
      !(publisher.termsCheckedAt ?? '').trim()
    ) {
      return {
        reasonCode: 'publisher_terms_not_documented',
        reason: `publisher "${key}" is a ${publisher.kind} and cannot be used as an independent source until its terms (URL, summary, date checked) are documented`,
      };
    }
    for (const other of known.values()) {
      if (other.kind === 'manufacturer' && other.groupKey.trim().toLowerCase() === group) {
        return {
          reasonCode: 'publisher_not_independent',
          reason: `publisher "${key}" is a ${publisher.kind} and cannot share group "${group}" with manufacturer "${other.key}": an independent source must be independent of the first`,
        };
      }
    }
  }

  return null;
}
