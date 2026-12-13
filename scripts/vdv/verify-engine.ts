import { isEntrypoint, type ReadQuery, withCatalogSnapshot } from './catalog-db';

export interface VerificationResult {
  recordId: string;
  table: 'vehicle_configurations';
  confidence: number;
  proposedStatus: 'verified' | 'possible' | 'unknown';
  matchedSpecs: number;
  totalSpecs: number;
  sources: string[];
  conflicts: string[];
  canAutoVerify: boolean;
}

export interface SpecObservation {
  definition_id: string;
  value_number: string | null;
  value_text: string | null;
  source_id: string | null;
}

/** One spec per definition. Count two distinct cited ids, not two copies of one row. */
export function scoreConfiguration(
  recordId: string,
  observations: SpecObservation[],
): VerificationResult {
  const byDefinition = new Map<string, Map<string, Set<string>>>();
  const sources = new Set<string>();
  for (const spec of observations) {
    const byValue = byDefinition.get(spec.definition_id) ?? new Map<string, Set<string>>();
    byDefinition.set(spec.definition_id, byValue);
    if (!spec.source_id || (spec.value_number === null && !spec.value_text?.trim())) continue;
    // pg returns numeric(14,4) as a canonical fixed-scale string. Do not round it or
    // treat a text rendering (or a value with different units) as a numeric match.
    const key = JSON.stringify([spec.value_number, spec.value_text]);
    const ids = byValue.get(key) ?? new Set<string>();
    ids.add(spec.source_id);
    byValue.set(key, ids);
    sources.add(spec.source_id);
  }

  let matchedSpecs = 0;
  const conflicts: string[] = [];
  for (const [definition, values] of byDefinition) {
    if ([...values.values()].some((ids) => ids.size >= 2)) matchedSpecs++;
    if (values.size > 1) conflicts.push(definition);
  }
  const totalSpecs = byDefinition.size;
  // Floor, so 89.x% can never be rounded into a verified proposal.
  const confidence = totalSpecs ? Math.floor((matchedSpecs * 100) / totalSpecs) : 0;
  const canAutoVerify = confidence >= 90 && conflicts.length === 0;
  return {
    recordId,
    table: 'vehicle_configurations',
    confidence,
    proposedStatus: canAutoVerify ? 'verified' : confidence >= 50 ? 'possible' : 'unknown',
    matchedSpecs,
    totalSpecs,
    sources: [...sources].sort(),
    conflicts: conflicts.sort(),
    canAutoVerify,
  };
}

export class VdvEngine {
  constructor(private readonly query: ReadQuery) {}

  async verifyConfiguration(id: string): Promise<VerificationResult> {
    const [configuration] = await this.query<{ id: string }>(
      'SELECT id FROM public.vehicle_configurations WHERE id = $1',
      [id],
    );
    if (!configuration) throw new Error('Configuration not found');
    const specs = await this.query<SpecObservation>(
      `SELECT definition_id, value_number::text, value_text, source_id
       FROM public.vehicle_specifications WHERE vehicle_configuration_id = $1
       ORDER BY definition_id`,
      [id],
    );
    return scoreConfiguration(configuration.id, specs);
  }

  async batchVerify(limit = 100): Promise<VerificationResult[]> {
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('Batch limit must be positive');
    const configs = await this.query<{ id: string }>(
      `SELECT id FROM public.vehicle_configurations WHERE verification_status = 'unverified'
       ORDER BY created_at, id LIMIT $1`,
      [limit],
    );
    const results: VerificationResult[] = [];
    for (const { id } of configs) results.push(await this.verifyConfiguration(id));
    return results;
  }
}

if (isEntrypoint(import.meta.url)) {
  withCatalogSnapshot(async (query) => {
    const engine = new VdvEngine(query);
    const configId = process.argv[2];
    const result = configId
      ? await engine.verifyConfiguration(configId)
      : await engine.batchVerify();
    console.log(JSON.stringify(result, null, 2));
  }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'VDV scoring failed');
    process.exitCode = 1;
  });
}
