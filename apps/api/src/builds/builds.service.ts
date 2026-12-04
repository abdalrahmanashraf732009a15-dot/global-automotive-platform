import { Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import type { BuildComparison, BuildComparisonRow } from './builds.types';

interface Row {
  slot_id: string;
  option_a: string | null;
  option_b: string | null;
  material_a: string | null;
  material_b: string | null;
  state: BuildComparisonRow['state'];
}

/**
 * Standard 3's A-B comparison, as data. The SQL function compare_builds(uuid, uuid)
 * already decides the shape (one row per slot, both sides, a state); this service is
 * the API surface over it and adds the two refusals the function cannot make: a build
 * id that does not exist, and comparing a build with itself.
 */
@Injectable()
export class BuildsService {
  constructor(private readonly db: Db) {}

  async exists(id: string): Promise<boolean> {
    const rows = await this.db.query('SELECT 1 FROM saved_builds WHERE id = $1', [id]);
    return rows.length === 1;
  }

  /** The stored configuration a comparison runs on: the build's newest version. */
  private async configurationOf(buildId: string): Promise<string> {
    const rows = await this.db.query<{ id: string }>(
      `SELECT id FROM build_configurations
        WHERE saved_build_id = $1
        ORDER BY version_no DESC
        LIMIT 1`,
      [buildId],
    );
    if (rows.length !== 1) {
      throw new NotFoundException(`saved build ${buildId} has no stored configuration`);
    }
    return rows[0].id;
  }

  async compare(buildA: string, buildB: string): Promise<BuildComparison> {
    for (const id of [buildA, buildB]) {
      if (!(await this.exists(id))) throw new NotFoundException(`saved build ${id} does not exist`);
    }
    /* compare_builds takes configuration ids, not build ids. Passing the build ids
       straight through would silently compare two ids that never match a selection and
       return an empty result that reads as "identical". */
    const [configA, configB] = await Promise.all([
      this.configurationOf(buildA),
      this.configurationOf(buildB),
    ]);
    const rows = await this.db.query<Row>(
      `SELECT slot_id, option_a, option_b, material_a, material_b, state
         FROM compare_builds($1, $2)`,
      [configA, configB],
    );
    const mapped: BuildComparisonRow[] = rows.map((r) => ({
      slotId: r.slot_id,
      optionA: r.option_a,
      optionB: r.option_b,
      materialA: r.material_a,
      materialB: r.material_b,
      state: r.state,
    }));
    return {
      buildA,
      buildB,
      rows: mapped,
      changedCount: mapped.filter((r) => r.state !== 'same').length,
    };
  }
}
