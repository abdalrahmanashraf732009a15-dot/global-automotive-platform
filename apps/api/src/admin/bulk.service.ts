import { BadRequestException, HttpException, Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { AdminService, Actor, mapDbError } from './admin.service';
import { ipSha256 } from './admin-users.service';
import { ReviewTableSpec } from './allowed-tables';
import { BulkApproveDto, BulkApproveResponse, BulkFailure } from './dto/bulk-approve.dto';

/**
 * Bulk approval (order 042: at most 500 rows per call).
 *
 * Each row is approved through the same call the single-row route makes, inside
 * one transaction with a savepoint per row: a row the database refuses (a licence
 * with no evidence, a picture whose licence is not displayable) is reported in
 * `failed` and does not take the rest of the batch with it, and a batch that
 * fails everywhere still leaves the database exactly as it was.
 */
@Injectable()
export class BulkService {
  constructor(private readonly admin: AdminService) {}

  async approve(table: string, dto: BulkApproveDto, actor: Actor): Promise<BulkApproveResponse> {
    const spec = this.admin.spec(table);
    /* Compatibility is approved one scoped claim at a time. A bulk call
       cannot show each car scope/source/reference-only state, so allowing
       it would let unreviewed transferred claims pass as verified. */
    if (spec.table === 'compatibility_records') {
      throw new BadRequestException({
        code: 'COMPATIBILITY_BULK_APPROVAL_FORBIDDEN',
        message:
          'compatibility records must be approved individually after checking scope and source',
      });
    }
    const ids = [...new Set(dto.ids)];
    const confidence = dto.confidence ?? 100;

    return this.admin.transaction(async (client) => {
      let approved = 0;
      const failed: BulkFailure[] = [];
      for (const id of ids) {
        await client.query('SAVEPOINT bulk_row');
        try {
          const before = await this.admin.lockRow(client, spec, id);
          await this.admin.applyApproval(client, spec, id, before, confidence, dto.reason, actor);
          await this.auditRow(client, actor, spec, id, before.status, dto.reason, confidence);
          await client.query('RELEASE SAVEPOINT bulk_row');
          approved += 1;
        } catch (err) {
          await client.query('ROLLBACK TO SAVEPOINT bulk_row').catch(() => {});
          const mapped = mapDbError(err) as Error;
          failed.push({
            id,
            code: failureCode(mapped),
            message: mapped.message,
          });
        }
      }
      return { table: spec.table, approved, requested: ids.length, failed };
    });
  }

  private async auditRow(
    client: PoolClient,
    actor: Actor,
    spec: ReviewTableSpec,
    id: string,
    before: string,
    reason: string,
    confidence: number,
  ): Promise<void> {
    await this.admin.audit(client, actor, 'admin.review.bulk_approve', spec.table, id, {
      before,
      after: spec.kind === 'verification' ? 'verified' : (spec.approveStatus ?? ''),
      reason,
      confidence: spec.kind === 'verification' ? confidence : undefined,
      ip_sha256: ipSha256(actor.ip),
    });
  }
}

/** The error code a failed row reports: the API's own code when it has one. */
function failureCode(err: Error): string {
  if (err instanceof HttpException) {
    const body = err.getResponse() as { code?: string } | string;
    if (typeof body !== 'string' && body.code) return body.code;
  }
  return 'APPROVAL_FAILED';
}
