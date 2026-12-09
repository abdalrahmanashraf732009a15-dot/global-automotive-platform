/**
 * The one statement the importer uses to record a claim about a value.
 *
 * Exported rather than inlined in the importer for two reasons: the schema test runs this
 * exact statement against the real 0021 tables (so the importer's SQL is proved, not just
 * the schema's rules), and the four fields rule 6 asks for (source, reference URL, market,
 * date accessed) are visible in one place instead of buried in a loop.
 *
 * The publisher columns are not in the column list on purpose: the trigger
 * prepare_spec_source_claim() copies the publisher and its group from the source, so a
 * caller cannot claim a publisher its source does not have, and a source with no registered
 * publisher is refused with the reason the rule asks for.
 */
export const CLAIM_UPSERT_SQL = `
INSERT INTO spec_source_claims
  (specification_id, data_source_id, market_id, reference_url, retrieved_at,
   claimed_value_number, claimed_value_text, claimed_unit, quoted_line, agreement)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::claim_agreement)
ON CONFLICT (specification_id, data_source_id) DO UPDATE SET
  market_id            = EXCLUDED.market_id,
  reference_url        = EXCLUDED.reference_url,
  retrieved_at         = EXCLUDED.retrieved_at,
  claimed_value_number = EXCLUDED.claimed_value_number,
  claimed_value_text   = EXCLUDED.claimed_value_text,
  claimed_unit         = EXCLUDED.claimed_unit,
  quoted_line          = EXCLUDED.quoted_line,
  agreement            = EXCLUDED.agreement,
  recorded_at          = now()
RETURNING id`;
