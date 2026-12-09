/**
 * The publishers the importer is allowed to record claims for.
 *
 * Why a config and not a guess. Decision 1 counts publishers, so the importer has to know
 * which organisation published a page before it can record a claim about a value. Deriving
 * the publisher from the URL host would decide, silently, that toyota.com.sa and toyota.com
 * are two publishers, which is the exact mistake the owner's first rule forbids. So the
 * publisher of each host is written down here, with the evidence it rests on, and a host
 * that is not listed gets no claim: the value is still imported, and the run reports the
 * host so it can be registered deliberately.
 *
 * The evidence for the two Saudi sites comes from data/PUBLISHER-OPERATOR.json (checked
 * 2026-12-04): the Toyota and Lexus Saudi pages name Abdul Latif Jameel, the importer, and
 * the rest name no importer at all. A distributor is therefore registered as an official
 * distributor in its manufacturer's group, which is what makes its page the same publisher
 * as the manufacturer's own page under rule 1.
 *
 * What this file deliberately does not decide: whether two brands belong to one corporate
 * group (Audi and Skoda, for instance). groupKey is the field that expresses it, and the
 * repository holds no documented evidence for those groupings, so each brand is its own
 * group until someone records the evidence. A wrong group here would let one organisation
 * confirm its own figures, so it is left as a decision rather than a guess.
 */
import { publisherProblem, type PublisherRegistration } from '../verification/policy.js';

export type PublisherConfig = PublisherRegistration & {
  /** Hosts (lowercase, no leading "www.") this publisher publishes on. */
  hosts: string[];
  /** The market the publisher operates in, when it is a market-level publisher. */
  marketCode?: string;
  /** Why this row exists, so the next reader can check it instead of trusting it. */
  evidence: string;
};

export const PUBLISHERS: readonly PublisherConfig[] = [
  {
    key: 'toyota',
    name: 'Toyota Motor Corporation',
    kind: 'manufacturer',
    groupKey: 'toyota',
    hosts: ['toyota.com.eg'],
    evidence:
      'toyota.com.eg is the Toyota Egypt brand site; the operator is not audited, and it is a Toyota group domain either way.',
  },
  {
    key: 'toyota-ksa-alj',
    name: 'Abdul Latif Jameel (Toyota Saudi Arabia)',
    legalName: 'Abdul Latif Jameel Motors',
    kind: 'official_distributor',
    groupKey: 'toyota',
    manufacturerKey: 'toyota',
    marketCode: 'SA',
    hosts: ['toyota.com.sa'],
    evidence:
      'data/PUBLISHER-OPERATOR.json: the Toyota KSA page titles name Abdul Latif Jameel, the importer, on toyota.com.sa. Same group as Toyota, so its page cannot confirm a Toyota page.',
  },
  {
    key: 'lexus',
    name: 'Lexus (Toyota Motor Corporation)',
    kind: 'manufacturer',
    groupKey: 'toyota',
    hosts: [],
    evidence:
      'Lexus is a Toyota Motor Corporation brand, so it shares the Toyota group. The Saudi site is registered separately as the importer that operates it.',
  },
  {
    key: 'lexus-ksa-alj',
    name: 'Abdul Latif Jameel (Lexus Saudi Arabia)',
    legalName: 'Abdul Latif Jameel Motors',
    kind: 'official_distributor',
    groupKey: 'toyota',
    manufacturerKey: 'lexus',
    marketCode: 'SA',
    hosts: ['lexus.com.sa'],
    evidence:
      'data/PUBLISHER-OPERATOR.json: the Lexus KSA pages name Abdul Latif Jameel in the page text (lexus.com.sa/en/vehicles/lx/full-specs, ES and RX).',
  },
  {
    key: 'nissan',
    name: 'Nissan Motor Co., Ltd.',
    kind: 'manufacturer',
    groupKey: 'nissan',
    hosts: [
      'nissan-saudiarabia.com',
      'nissan.com.eg',
      'nissan-dubai.com',
      // The dataset cites the English pages under a language subdomain
      // (en.nissan-saudiarabia.com, en.nissan.com.eg, en.nissan-dubai.com). Matching is by
      // exact host, so leaving these out gave every Nissan value no claim at all: 662 of the
      // 1791 values, and the only sign was an unregisteredSources entry in the import report.
      'en.nissan-saudiarabia.com',
      'en.nissan.com.eg',
      'en.nissan-dubai.com',
    ],
    evidence:
      'data/PUBLISHER-OPERATOR.json lists the Saudi and Egyptian Nissan sites as naming no importer; the Dubai site is a Nissan brand domain (operator not audited). The en.* hosts are the same three sites, in English.',
  },
  {
    key: 'chery',
    name: 'Chery Automobile Co., Ltd.',
    kind: 'manufacturer',
    groupKey: 'chery',
    hosts: ['chery-eg.com'],
    evidence: 'data/PUBLISHER-OPERATOR.json: chery-eg.com names no importer.',
  },
  {
    key: 'chevrolet',
    name: 'Chevrolet (General Motors)',
    kind: 'manufacturer',
    groupKey: 'chevrolet',
    hosts: ['chevroletarabia.com'],
    evidence: 'data/PUBLISHER-OPERATOR.json: chevroletarabia.com names no importer.',
  },
  {
    key: 'mg',
    name: 'MG Motor',
    kind: 'manufacturer',
    groupKey: 'mg',
    hosts: ['mgmotor.com.eg'],
    evidence: 'data/PUBLISHER-OPERATOR.json: mgmotor.com.eg names no importer.',
  },
  {
    key: 'mitsubishi',
    name: 'Mitsubishi Motors Corporation',
    kind: 'manufacturer',
    groupKey: 'mitsubishi',
    hosts: ['mitsubishi-motors.com.sa'],
    evidence: 'data/PUBLISHER-OPERATOR.json: mitsubishi-motors.com.sa names no importer.',
  },
  {
    key: 'audi',
    name: 'Audi AG',
    kind: 'manufacturer',
    groupKey: 'audi',
    hosts: ['uploads.audi.com', 'media.audi.com'],
    evidence:
      'the dataset reads Audi technical data sheets served from audi.com (operator audit not done).',
  },
  {
    key: 'bmw',
    name: 'BMW AG',
    kind: 'manufacturer',
    groupKey: 'bmw',
    hosts: ['bmw-saudiarabia.com'],
    evidence:
      'the dataset reads BMW Saudi Arabia brochures served from the BMW brand domain (operator audit not done).',
  },
  {
    key: 'mercedes-benz',
    name: 'Mercedes-Benz AG',
    kind: 'manufacturer',
    groupKey: 'mercedes-benz',
    hosts: ['mercedes-benz.com.eg'],
    evidence: 'the dataset reads the Mercedes-Benz Egypt brand site (operator audit not done).',
  },
];

/**
 * The statement the importer uses to register one publisher. Exported so the schema test can
 * run the registry through the real tables: a registry row the database refuses is a registry
 * the importer cannot use, and the failure belongs in a test rather than in a run.
 */
export const PUBLISHER_UPSERT_SQL = `
INSERT INTO publishers
  (publisher_key, name, legal_name, kind, group_key, manufacturer_id, market_id,
   terms_url, terms_summary, terms_checked_at)
VALUES ($1,$2,$3,$4::publisher_kind,$5,
        (SELECT id FROM publishers WHERE publisher_key = $6),
        (SELECT id FROM markets WHERE code = $7),
        $8,$9,$10)
ON CONFLICT (publisher_key) DO UPDATE SET
  name = EXCLUDED.name, legal_name = EXCLUDED.legal_name, kind = EXCLUDED.kind,
  group_key = EXCLUDED.group_key, manufacturer_id = EXCLUDED.manufacturer_id,
  market_id = COALESCE(EXCLUDED.market_id, publishers.market_id),
  terms_url = EXCLUDED.terms_url, terms_summary = EXCLUDED.terms_summary,
  terms_checked_at = EXCLUDED.terms_checked_at, updated_at = now()
RETURNING id`;

/** The registry in the order it must be written: manufacturers before the distributors that
 *  name them, because a distributor's manufacturer has to exist first. */
export function publishersInWriteOrder(): readonly PublisherConfig[] {
  return [...PUBLISHERS].sort(
    (a, b) => Number(a.kind !== 'manufacturer') - Number(b.kind !== 'manufacturer'),
  );
}

/** Lowercase host without a leading "www.", or null when the URL cannot be read. */
export function hostOf(url: string): string | null {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host.startsWith('www.') ? host.slice(4) : host;
  } catch {
    return null;
  }
}

/** The registered publisher for a source URL, or null when the host is not registered. */
export function publisherForUrl(url: string): PublisherConfig | null {
  const host = hostOf(url);
  if (!host) return null;
  return PUBLISHERS.find((publisher) => publisher.hosts.includes(host)) ?? null;
}

/** The registry as a map, and the problems in it. The importer refuses to run when the
 *  config itself breaks a rule, because a registry that breaks rule 1 or 3 would let the
 *  database accept a confirmation that should never have been possible. */
export function publisherRegistryProblems(): { key: string; reasonCode: string; reason: string }[] {
  const known = new Map(PUBLISHERS.map((publisher) => [publisher.key, publisher]));
  const problems: { key: string; reasonCode: string; reason: string }[] = [];
  for (const publisher of PUBLISHERS) {
    const problem = publisherProblem(publisher, known);
    if (problem) problems.push({ key: publisher.key, ...problem });
  }
  return problems;
}
