import { Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string | null;
  status: 'pending' | 'active' | 'suspended' | 'deleted';
  localeCode: string | null;
  createdAt: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly db: Db) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.find('lower(email) = lower($1)', email);
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.find('id = $1', id);
  }

  async rolesOf(userId: string): Promise<string[]> {
    const rows = await this.db.query<{ code: string }>(
      'SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1 ORDER BY r.code',
      [userId],
    );
    return rows.map((r) => r.code);
  }

  async touchLogin(userId: string): Promise<void> {
    await this.db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [userId]);
  }

  private async find(where: string, param: string): Promise<UserRecord | null> {
    const rows = await this.db.query<{
      id: string;
      email: string;
      password_hash: string | null;
      status: UserRecord['status'];
      locale_code: string | null;
      created_at: string;
    }>(
      `SELECT id, email, password_hash, status, locale_code, created_at::text FROM users WHERE ${where}`,
      [param],
    );
    const r = rows[0];
    return r
      ? {
          id: r.id,
          email: r.email,
          passwordHash: r.password_hash,
          status: r.status,
          localeCode: r.locale_code,
          createdAt: r.created_at,
        }
      : null;
  }
}
