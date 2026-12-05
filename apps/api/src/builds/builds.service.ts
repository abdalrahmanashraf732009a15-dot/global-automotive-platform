import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import type { BuildComparison, BuildComparisonRow } from './builds.types';

interface Row {
  slot_id: string;
  option_a: string | null;
  option_b: string | null;
  material_a: string | null;
  material_b: string | null;
  state: BuildComparisonRow['state'];
  slot_name: string | null;
  option_a_name: string | null;
  option_b_name: string | null;
}

/**
 * Standard 3's A-B comparison, as data. The SQL function compare_builds(uuid, uuid)
 * already decides the shape (one row per slot, both sides, a state); this service is
 * the API surface over it and adds the refusals the function cannot make: a build id
 * that does not exist, and a caller who is not allowed to read one of the two builds.
 */
@Injectable()
export class BuildsService {
  constructor(private readonly db: Db) {}

  /**
   * A comparison reads two builds, so the caller has to be allowed to read each of them:
   * the owner, or anybody once the build is shared. unlisted is readable by whoever holds
   * the id, which is what a comparison link is; public is readable by all.
   * A build that does not exist is a 404 and a build the caller may not read is a 403:
   * an authorisation refusal that pretends the build is missing hides the difference
   * between a typo and someone else's build.
   */
  private async requireReadable(actorId: string, buildId: string): Promise<void> {
    const rows = await this.db.query<{ user_id: string; visibility: string }>(
      'SELECT user_id, visibility FROM saved_builds WHERE id = $1',
      [buildId],
    );
    if (rows.length !== 1) throw new NotFoundException(`saved build ${buildId} does not exist`);
    const { user_id: ownerId, visibility } = rows[0];
    const shared = visibility === 'public' || visibility === 'unlisted';
    if (ownerId !== actorId && !shared) {
      throw new ForbiddenException({
        code: 'BUILD_NOT_READABLE',
        message: `you are not allowed to read saved build ${buildId}`,
      });
    }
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

  async compare(actorId: string, buildA: string, buildB: string): Promise<BuildComparison> {
    /* Sequential on purpose: the first unreadable build is the one named in the refusal,
       so the answer points at the build that actually stopped the comparison. */
    await this.requireReadable(actorId, buildA);
    await this.requireReadable(actorId, buildB);
    /* compare_builds takes configuration ids, not build ids. Passing the build ids
       straight through would silently compare two ids that never match a selection and
       return an empty result that reads as "identical". */
    const [configA, configB] = await Promise.all([
      this.configurationOf(buildA),
      this.configurationOf(buildB),
    ]);
    /* The function answers with ids. A comparison a person reads needs the slot and option
       names, so they are joined here and the ids stay as the fallback. */
    const rows = await this.db.query<Row>(
      `SELECT cb.slot_id, cb.option_a, cb.option_b, cb.material_a, cb.material_b, cb.state,
              s.node_name       AS slot_name,
              oa.name           AS option_a_name,
              ob.name           AS option_b_name
         FROM compare_builds($1, $2) cb
         LEFT JOIN vehicle_customization_slots s ON s.id = cb.slot_id
         LEFT JOIN customization_options oa ON oa.id = cb.option_a
         LEFT JOIN customization_options ob ON ob.id = cb.option_b`,
      [configA, configB],
    );
    const mapped: BuildComparisonRow[] = rows.map((r) => ({
      slotId: r.slot_id,
      optionA: r.option_a,
      optionB: r.option_b,
      materialA: r.material_a,
      materialB: r.material_b,
      state: r.state,
      slotName: r.slot_name,
      optionAName: r.option_a_name,
      optionBName: r.option_b_name,
    }));
    return {
      buildA,
      buildB,
      rows: mapped,
      changedCount: mapped.filter((r) => r.state !== 'same').length,
    };
  }
}
