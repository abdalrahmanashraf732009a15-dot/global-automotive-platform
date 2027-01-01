import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import type { VerificationAuditEntry, VerificationStatusResponse } from './vdv.dto';

export type VerifiableTable =
  | 'asset_licenses'
  | 'engine_configurations'
  | 'vehicle_configurations'
  | 'dimensions'
  | 'vehicle_specifications'
  | 'vehicle_slot_options'
  | 'compatibility_records';

const CONFIGURATION = `SELECT id, verification_status, verified_by, verified_at
  FROM public.vehicle_configurations WHERE id = $1`;
const AUDIT = `SELECT id, table_name, record_id, old_status, new_status, confidence_level, reviewer, reason, at
  FROM public.verification_audit
  WHERE table_name = 'vehicle_configurations' AND record_id = $1
  ORDER BY at DESC, id DESC LIMIT $2`;

@Injectable()
export class VdvService {
  constructor(@Inject(Db) private readonly db: Db) {}

  async getStatus(id: string, includeAudit = false) {
    const [configuration] = await this.configuration(id);
    if (!includeAudit) {
      return { ...configuration, verified_by: null, latest_audit: null };
    }
    const [latestAudit] = await this.db.query<VerificationAuditEntry>(AUDIT, [id, 1]);
    return { ...configuration, latest_audit: latestAudit ?? null };
  }

  async getAuditTrail(id: string) {
    await this.configuration(id);
    return this.db.query<VerificationAuditEntry>(AUDIT, [id, 50]);
  }

  /** For authorized internal reviewers. No HTTP write route in WP3. */
  async approveVerified(
    table: VerifiableTable,
    id: string,
    confidence: number | null,
    actorId: string,
    reason?: string,
  ): Promise<void> {
    if (
      confidence === null ||
      !Number.isInteger(confidence) ||
      confidence < 90 ||
      confidence > 100
    ) {
      throw new BadRequestException('Confidence must be an integer from 90 to 100');
    }
    /* 0073: the database door refuses an approval with no reason; refuse it
       here too, before querying, so the caller hears it from the API. */
    if (!reason || reason.trim() === '') {
      throw new BadRequestException('A reason is required to mark a row verified');
    }
    await this.db.query('SELECT public.fn_approve_verified($1, $2, $3, $4, $5)', [
      table,
      id,
      confidence,
      actorId,
      reason ?? null,
    ]);
  }

  private async configuration(id: string) {
    const rows = await this.db.query<Omit<VerificationStatusResponse, 'latest_audit'>>(
      CONFIGURATION,
      [id],
    );
    if (!rows.length) throw new NotFoundException('Configuration not found');
    return rows;
  }
}
