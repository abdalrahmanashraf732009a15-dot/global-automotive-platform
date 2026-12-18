import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';
import { AccountRecord } from './accounts.dto';

interface AccountRow {
  id: string;
  email: string | null;
  phone: string | null;
  status: string;
  created_at: Date;
}

/** Postgres unique violation, and which index raised it. */
function uniqueViolation(err: unknown): string | null {
  const e = err as { code?: string; constraint?: string } | null;
  return e?.code === '23505' ? (e.constraint ?? 'unknown') : null;
}

const IDENTIFIER_OF: Record<string, string> = {
  ux_user_accounts_email: 'email address',
  ux_user_accounts_phone: 'phone number',
};

@Injectable()
export class AccountsService {
  constructor(private readonly db: Db) {}

  async create(input: { email?: string; phone?: string }): Promise<AccountRecord> {
    const email = input.email ? input.email.toLowerCase() : null;
    const phone = input.phone ?? null;
    if (!email && !phone)
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'An account needs an email address or a phone number',
      });

    let rows: AccountRow[];
    try {
      rows = await this.db.query<AccountRow>(
        `INSERT INTO user_accounts (email, phone)
         VALUES ($1, $2)
         RETURNING id, email, phone, status, created_at`,
        [email, phone],
      );
    } catch (err) {
      const index = uniqueViolation(err);
      if (index)
        throw new ConflictException({
          code: 'ACCOUNT_EXISTS',
          message: `An account with that ${IDENTIFIER_OF[index] ?? 'identifier'} already exists`,
        });
      throw err;
    }
    return this.toRecord(rows[0]);
  }

  async findById(id: string): Promise<AccountRecord | null> {
    const rows = await this.db.query<AccountRow>(
      `SELECT id, email, phone, status, created_at FROM user_accounts WHERE id = $1`,
      [id],
    );
    return rows[0] ? this.toRecord(rows[0]) : null;
  }

  private toRecord(row: AccountRow): AccountRecord {
    return {
      id: row.id,
      email: row.email,
      phone: row.phone,
      status: row.status,
      createdAt: row.created_at.toISOString(),
    };
  }
}
