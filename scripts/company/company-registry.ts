/**
 * The ten companies the platform is presented to, and the rights each has given us.
 *
 * The three rights are tracked apart because they are given apart. Mercedes-Benz is
 * the case that proves it: on 2026-12-09 it refused its images and its 3D models, and
 * the descriptive technical data stayed (Order 011, WP9 `company-licensing.md`,
 * "Mercedes Case"). One status column cannot hold that, and a single column is what a
 * company's legal team would read as a claim.
 *
 * The rule this file exists to hold: nothing is `approved` without a record. Every
 * right that is not `pending` has at least one line in `RIGHTS_EVIDENCE` saying where
 * the decision is and what it says, and `company-registry.test.ts` refuses a registry
 * where a decided right has no such line. A status with nothing behind it is the one
 * failure this file cannot allow.
 *
 * Order 011 §WP10 fixes the shape of `Company`. Two deliberate differences, both
 * recorded in `docs/reports/m1-wp10-company-readiness.md`:
 *
 * - `id` is the catalogue's own slug (`mercedes-benz`, not `mercedes`): the same slug
 *   `data/vehicles/<slug>/` and the WP7 candidate directories use, so a row here can
 *   be joined to the data it is about.
 * - `RIGHTS_EVIDENCE` and the helpers below are added. The order's shape can say what
 *   a right is; it cannot say why, and a reviewer has to be able to check the why.
 */

/** The five states a right can be in. `allowed` is not `approved`: descriptive facts
 *  published by the manufacturer carry no licence to grant, so their use is allowed
 *  without one — an internal decision, not a company's permission. `removed` is for a
 *  right that was granted and then withdrawn, which is a different thing from one that
 *  was never granted. `docs/architecture/company-licensing.md` is where the difference
 *  is written out. */
export const RIGHTS_STATUSES = ['pending', 'allowed', 'approved', 'rejected', 'removed'] as const;

export type RightsStatus = (typeof RIGHTS_STATUSES)[number];

export interface Company {
  id: string;
  name_en: string;
  name_ar: string;
  country: string;
  website: string;
  data_rights: RightsStatus;
  image_rights: RightsStatus;
  model_3d_rights: RightsStatus;
  /** The permission request went out on 2026-12-08 to all ten; the record is
   *  `docs/reports/contact-log.json`. */
  outreach_status: OutreachStatus;
  outreach_date?: string;
  /** The day the company answered, when one did. */
  response_date?: string;
  approval_date?: string;
  notes: string;
}

/** Where the conversation stands. Separate from the rights: a company can be contacted
 *  and answer nothing, and one can answer with a refusal that decides two of three
 *  rights. `rejected` here means the company answered, not that every right is refused. */
export const OUTREACH_STATUSES = [
  'pending',
  'contacted',
  'rejected',
  'approved',
  'removed',
] as const;

export type OutreachStatus = (typeof OUTREACH_STATUSES)[number];

/** The three rights, in the order the report's matrix prints them. */
export const RIGHTS_FIELDS = ['data_rights', 'image_rights', 'model_3d_rights'] as const;

export type RightsField = (typeof RIGHTS_FIELDS)[number];

/**
 * The ten, all at `pending` on the rights except Mercedes-Benz.
 *
 * Every one of them was written to on 2026-12-08 and carries `outreach_status:
 * 'contacted'`; one answered. A status here is a fact about a conversation that
 * happened, not a plan: the rights stay `pending` until a company says something
 * about them, and inventing an answer is the most expensive kind of wrong, because a
 * company would read a permission we never received.
 */
export const COMPANIES: readonly Company[] = [
  {
    id: 'bmw',
    name_en: 'BMW',
    name_ar: 'بي إم دبليو',
    country: 'Germany',
    website: 'https://www.bmw.com',
    data_rights: 'pending',
    image_rights: 'pending',
    model_3d_rights: 'pending',
    outreach_status: 'contacted',
    outreach_date: '2026-12-08',
    notes: 'Permission request sent 2026-12-08; no reply recorded.',
  },
  {
    id: 'mercedes-benz',
    name_en: 'Mercedes-Benz',
    name_ar: 'مرسيدس-بنز',
    country: 'Germany',
    website: 'https://www.mercedes-benz.com',
    data_rights: 'allowed',
    image_rights: 'rejected',
    model_3d_rights: 'rejected',
    outreach_status: 'rejected',
    outreach_date: '2026-12-08',
    response_date: '2026-12-09',
    approval_date: '2026-12-09',
    notes:
      'Refused its images and its 3D models on 2026-12-09: Niklas Fischer, Contract Manager Licensing at Mercedes-Benz Customer Solutions GmbH, answered the request of 2026-12-08. The descriptive data stays, allowed because it is fact and carries no licence; the reply says nothing about data. The star mark is still shipped in apps/web/src/components/brand-marks.ts and is not drawn today (WP10 report, F2).',
  },
  {
    id: 'audi',
    name_en: 'Audi',
    name_ar: 'أودي',
    country: 'Germany',
    website: 'https://www.audi.com',
    data_rights: 'pending',
    image_rights: 'pending',
    model_3d_rights: 'pending',
    outreach_status: 'contacted',
    outreach_date: '2026-12-08',
    notes: 'Permission request sent 2026-12-08; no reply recorded.',
  },
  {
    id: 'toyota',
    name_en: 'Toyota',
    name_ar: 'تويوتا',
    country: 'Japan',
    website: 'https://global.toyota',
    data_rights: 'pending',
    image_rights: 'pending',
    model_3d_rights: 'pending',
    outreach_status: 'contacted',
    outreach_date: '2026-12-08',
    notes: 'Two permission requests sent 2026-12-08; no reply recorded.',
  },
  {
    id: 'honda',
    name_en: 'Honda',
    name_ar: 'هوندا',
    country: 'Japan',
    website: 'https://global.honda',
    data_rights: 'pending',
    image_rights: 'pending',
    model_3d_rights: 'pending',
    outreach_status: 'contacted',
    outreach_date: '2026-12-08',
    notes: 'Permission request sent 2026-12-08; no reply recorded.',
  },
  {
    id: 'nissan',
    name_en: 'Nissan',
    name_ar: 'نيسان',
    country: 'Japan',
    website: 'https://www.nissan-global.com',
    data_rights: 'pending',
    image_rights: 'pending',
    model_3d_rights: 'pending',
    outreach_status: 'contacted',
    outreach_date: '2026-12-08',
    notes: 'Permission request sent 2026-12-08; no reply recorded.',
  },
  {
    id: 'hyundai',
    name_en: 'Hyundai',
    name_ar: 'هيونداي',
    country: 'South Korea',
    website: 'https://www.hyundai.com',
    data_rights: 'pending',
    image_rights: 'pending',
    model_3d_rights: 'pending',
    outreach_status: 'contacted',
    outreach_date: '2026-12-08',
    notes: 'Permission request sent 2026-12-08; no reply recorded.',
  },
  {
    id: 'kia',
    name_en: 'Kia',
    name_ar: 'كيا',
    country: 'South Korea',
    website: 'https://www.kia.com',
    data_rights: 'pending',
    image_rights: 'pending',
    model_3d_rights: 'pending',
    outreach_status: 'contacted',
    outreach_date: '2026-12-08',
    notes: 'Permission request sent 2026-12-08; no reply recorded.',
  },
  {
    id: 'chevrolet',
    name_en: 'Chevrolet',
    name_ar: 'شيفروليه',
    country: 'United States',
    website: 'https://www.chevrolet.com',
    data_rights: 'pending',
    image_rights: 'pending',
    model_3d_rights: 'pending',
    outreach_status: 'contacted',
    outreach_date: '2026-12-08',
    notes: 'Permission request sent 2026-12-08 to GM (Chevrolet/Cadillac); no reply recorded.',
  },
  {
    id: 'lexus',
    name_en: 'Lexus',
    name_ar: 'لكزس',
    country: 'Japan',
    website: 'https://www.lexus.com',
    data_rights: 'pending',
    image_rights: 'pending',
    model_3d_rights: 'pending',
    outreach_status: 'contacted',
    outreach_date: '2026-12-08',
    notes: 'Permission request sent 2026-12-08; no reply recorded.',
  },
];

/**
 * Why a decided right is what it is: one line per source, with the source's own words.
 *
 * `source` is a path in this repository, never an order number and never a branch that
 * is not this one: a reader has to be able to open it. `quote` is copied from that
 * file character for character, and `company-registry.test.ts` reads each file and
 * fails if the words are not there. A quote that has drifted from its source is worse
 * than no quote, because it reads as evidence while being a paraphrase.
 *
 * A pending right has no line here on purpose: there is nothing to cite.
 */
export type RightsEvidence = {
  company_id: string;
  field: RightsField;
  status: RightsStatus;
  /** A path in this repository. Absent when the record itself is still missing. */
  source?: string;
  /** Copied from `source` character for character. Absent for the same reason. */
  quote?: string;
  /** Set when the status is recorded but the record behind it has not been supplied.
   *  A status with a marker is a status waiting for its proof, and it says so out
   *  loud instead of borrowing a sentence from somewhere else. */
  awaiting_source?: true;
  /** What has to arrive, when `awaiting_source` is set. */
  missing?: string;
};

export const RIGHTS_EVIDENCE: readonly RightsEvidence[] = [
  {
    company_id: 'mercedes-benz',
    field: 'data_rights',
    status: 'allowed',
    source: 'docs/architecture/company-rights-status.md',
    quote:
      "Mercedes data: allowed — the manager's decision, Orders 010/014 (14 Dec 2026): descriptive data, no licence applies.",
  },
  {
    company_id: 'mercedes-benz',
    field: 'image_rights',
    status: 'rejected',
    source: 'docs/reports/contact-log.json',
    quote:
      'Unfortunately, your proposed project does not currently align with our licensing strategy and brand positioning. Therefore, we are unable to support your request at this time.',
  },
  {
    company_id: 'mercedes-benz',
    field: 'image_rights',
    status: 'rejected',
    source: 'docs/legal/nominative-use.md',
    quote: 'No manufacturer photography is shown on the site.',
  },
  {
    company_id: 'mercedes-benz',
    field: 'model_3d_rights',
    status: 'rejected',
    source: 'docs/reports/contact-log.json',
    quote:
      'Unfortunately, your proposed project does not currently align with our licensing strategy and brand positioning. Therefore, we are unable to support your request at this time.',
  },
];

/** The evidence lines that are waiting for their record. A list, not a failure: the
 *  status is real and its proof is not here yet. */
export function awaitingSource(
  evidence: readonly RightsEvidence[] = RIGHTS_EVIDENCE,
): RightsEvidence[] {
  return evidence.filter((line) => line.awaiting_source === true);
}

/** One company by its catalogue slug, or `undefined`. Never a nearest match. */
export function companyById(id: string): Company | undefined {
  return COMPANIES.find((company) => company.id === id);
}

/** The evidence lines behind one right of one company. Empty means nothing to cite. */
export function evidenceFor(
  companyId: string,
  field: RightsField,
  evidence: readonly RightsEvidence[] = RIGHTS_EVIDENCE,
): RightsEvidence[] {
  return evidence.filter((line) => line.company_id === companyId && line.field === field);
}

/**
 * Every decided right that has no evidence line, as `"<company>/<field>=<status>"`.
 *
 * A right is decided when it is anything but `pending`. This is the list the test
 * asserts is empty: it is what stops an `approved` from being typed in.
 */
export function undecidedWithoutEvidence(
  companies: readonly Company[] = COMPANIES,
  evidence: readonly RightsEvidence[] = RIGHTS_EVIDENCE,
): string[] {
  const missing: string[] = [];
  for (const company of companies) {
    for (const field of RIGHTS_FIELDS) {
      const status = company[field];
      if (status === 'pending') continue;
      const lines = evidenceFor(company.id, field, evidence);
      if (lines.length === 0) missing.push(`${company.id}/${field}=${status}`);
    }
  }
  return missing;
}

/**
 * The evidence lines that cite a status the company row does not carry.
 *
 * The other half of the same rule: a quote left behind after a status changed is a
 * record of a decision that no longer exists, and it reads as support for the new one.
 */
export function evidenceOutOfStep(
  companies: readonly Company[] = COMPANIES,
  evidence: readonly RightsEvidence[] = RIGHTS_EVIDENCE,
): string[] {
  const wrong: string[] = [];
  for (const line of evidence) {
    const company = companies.find((row) => row.id === line.company_id);
    if (!company) {
      wrong.push(`${line.company_id}/${line.field}: no such company`);
      continue;
    }
    if (company[line.field] !== line.status) {
      wrong.push(
        `${line.company_id}/${line.field}: evidence says ${line.status}, row says ${company[line.field]}`,
      );
    }
  }
  return wrong;
}

/**
 * Refuses a registry that breaks either half of the rule. The test calls this; a
 * future reader can call it from a script before a company deck is built.
 */
export function assertRegistryIsHonest(
  companies: readonly Company[] = COMPANIES,
  evidence: readonly RightsEvidence[] = RIGHTS_EVIDENCE,
): void {
  const missing = undecidedWithoutEvidence(companies, evidence);
  if (missing.length > 0) {
    throw new Error(`decided rights with no evidence: ${missing.join(', ')}`);
  }
  const outOfStep = evidenceOutOfStep(companies, evidence);
  if (outOfStep.length > 0) {
    throw new Error(`evidence that contradicts its row: ${outOfStep.join(', ')}`);
  }
}

/** The rights that forbid shipping an asset of that kind for that company. */
export function refusedRights(
  companies: readonly Company[] = COMPANIES,
): { company_id: string; field: RightsField }[] {
  const refused: { company_id: string; field: RightsField }[] = [];
  for (const company of companies) {
    for (const field of RIGHTS_FIELDS) {
      if (company[field] === 'rejected' || company[field] === 'removed') {
        refused.push({ company_id: company.id, field });
      }
    }
  }
  return refused;
}
