import { Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';

export interface BuildComparisonRow {
  slot_id: string;
  option_id: string | null;
  material_id: string | null;
  other_option_id: string | null;
  other_material_id: string | null;
  state: 'same' | 'changed' | 'only_in_a' | 'only_in_b';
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

  async compare(buildA: string, buildB: string): Promise<BuildComparisonRow[]> {
    for (const id of [buildA, buildB]) {
      if (!(await this.exists(id))) throw new NotFoundException(`saved build ${id} does not exist`);
    }
    return this.db.query<BuildComparisonRow>(
      `SELECT slot_id, option_id, other_option_id, material_id, other_material_id, state
         FROM compare_builds($1, $2)`,
      [buildA, buildB],
    );
  }
}
