/**
 * The 3D model licence gate (order 056, WP46).
 *
 * One rule, from the orders: CC0, CC-BY with attribution, or CC-BY-SA with attribution
 * (order 068 §4 allows ShareAlike for 3D, because the credit and the licence are published
 * beside the model). CC-BY-NC and CC-BY-ND are refused, and a model with no licence URL is
 * refused because a row that does not say where its licence comes from cannot be checked
 * later.
 *
 * The classes themselves are not re-implemented here. `tools/licenses/license-policy.mjs`
 * owns both halves of the policy (license-policy-2d.json, license-policy-3d.json) and is
 * what the image pipeline, the 3D pipeline and the database allow-list all ask. This module
 * maps a provider's licence into a policy type and asks the 3D half, so the studio cannot
 * end up with a looser rule than the rest of the project.
 */
import {
  POLICY,
  checkLicenseType,
  normalizeLicenseType,
} from '../../tools/licenses/license-policy.mjs';

/** Sketchfab's licence slugs, mapped onto the policy's types. */
const PROVIDER_LICENCES = {
  cc0: 'CC0-1.0',
  by: 'CC-BY-4.0',
  'by-sa': 'CC-BY-SA-4.0',
  /* The published catalogue (apps/web/src/data/catalogue-3d.json) spells the same two
     licences this way. One vocabulary, or the gate refuses the file the site serves. */
  'cc-by': 'CC-BY-4.0',
  'cc-by-sa': 'CC-BY-SA-4.0',
  'by-nd': 'CC-BY-ND-4.0',
  'by-nc': 'CC-BY-NC-4.0',
  'by-nc-sa': 'CC-BY-NC-SA-4.0',
  'by-nc-nd': 'CC-BY-NC-ND-4.0',
};

/**
 * Sketchfab's search endpoint returns only a licence label ({"uid","label"}); the detail
 * endpoint returns the slug and the URL. Both are mapped here so the cheap filter can run
 * before a download and the row still carries the provider's own URL once it is fetched.
 */
const PROVIDER_LABELS = {
  'cc0 public domain': 'CC0-1.0',
  'cc attribution': 'CC-BY-4.0',
  'cc attribution-sharealike': 'CC-BY-SA-4.0',
  'cc attribution-noderivs': 'CC-BY-ND-4.0',
  'cc attribution-noderivatives': 'CC-BY-ND-4.0',
  'cc attribution-noncommercial': 'CC-BY-NC-4.0',
  'cc attribution-noncommercial-sharealike': 'CC-BY-NC-SA-4.0',
  'cc attribution-noncommercial-noderivs': 'CC-BY-NC-ND-4.0',
  'cc attribution-noncommercial-noderivatives': 'CC-BY-NC-ND-4.0',
};

export function licenseTypeFromProvider(slug, label) {
  /* A row that already stores a policy type (the catalogue does) is accepted as itself
     when the policy allows it, so the validator and the pipeline agree on one vocabulary. */
  if (slug) {
    const normalized = normalizeLicenseType(slug);
    const asPolicyType = (POLICY.scopes.models3d ?? []).find(
      (type) => normalizeLicenseType(type) === normalized,
    );
    if (asPolicyType) return asPolicyType;
  }
  if (slug) {
    const key = String(slug).trim().toLowerCase();
    if (PROVIDER_LICENCES[key]) return PROVIDER_LICENCES[key];
  }
  if (label) {
    const key = String(label).trim().toLowerCase().replace(/\s+/g, ' ');
    if (PROVIDER_LABELS[key]) return PROVIDER_LABELS[key];
  }
  return null;
}

/**
 * The cheap question, asked before a download: is this licence class allowed at all?
 *
 * Search results carry a label and no URL, so this check cannot require the URL — the
 * final verdict does, and it runs on the detail response once the model is fetched.
 */
export function licenceTypeAllowed(licence) {
  const licenseType = licenseTypeFromProvider(licence?.slug, licence?.label);
  if (!licenseType) return false;
  return checkLicenseType(licenseType, 'models3d').ok;
}

/**
 * The verdict for one candidate's licence block.
 *
 * @param {{slug?: string, url?: string, label?: string}} licence the provider's block
 * @returns {{ok: boolean, licenseType: string|null, licenseUrl: string|null, attributionRequired: boolean, reason: string|null}}
 */
export function licenceVerdict(licence) {
  const licenseType = licenseTypeFromProvider(licence?.slug, licence?.label);
  const licenseUrl =
    typeof licence?.url === 'string' && licence.url.startsWith('http') ? licence.url : null;

  if (!licenseType) {
    return {
      ok: false,
      licenseType: null,
      licenseUrl,
      attributionRequired: false,
      reason: `licence not in the allow-list: ${licence?.slug ?? licence?.label ?? 'none'}`,
    };
  }
  if (!licenseUrl) {
    return {
      ok: false,
      licenseType,
      licenseUrl: null,
      attributionRequired: false,
      reason: 'no licence URL on the record',
    };
  }
  const policy = checkLicenseType(licenseType, 'models3d');
  if (!policy.ok) {
    return {
      ok: false,
      licenseType,
      licenseUrl,
      attributionRequired: false,
      reason: policy.reason,
    };
  }
  return {
    ok: true,
    licenseType,
    licenseUrl,
    attributionRequired: licenseType.startsWith('CC-BY'),
    reason: null,
  };
}

/**
 * The attribution text a CC-BY model must carry, in the form the project already uses
 * for its two Stage 02 models (docs/licenses/3d-models.json).
 */
export function attributionText({ title, author, sourceUrl, licenseType, licenseUrl }) {
  return `"${title}" (${sourceUrl}) by ${author}, licensed ${licenseType} (${licenseUrl})`;
}
