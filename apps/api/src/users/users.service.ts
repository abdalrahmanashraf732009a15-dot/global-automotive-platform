import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import type { Selectable, Users } from '@gap/db/src/db-types';

export interface ProfileRecord {
  userId: string;
  email: string;
  roles: string[];
  localeCode: string | null;
  displayName: string | null;
  handle: string | null;
  bio: string | null;
  countryCode: string | null;
  units: string;
  isPublic: boolean;
}

export interface ProfilePatch {
  displayName?: string;
  handle?: string;
  bio?: string | null;
  countryCode?: string | null;
  units?: string;
  isPublic?: boolean;
  localeCode?: string | null;
}

interface ProfileRow {
  email: string;
  locale_code: string | null;
  display_name: string | null;
  handle: string | null;
  bio: string | null;
  country_code: string | null;
  units: string | null;
  is_public: boolean | null;
}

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

  /** Current roles for an active account, or null when the account is no
   * longer active. Access tokens carry a role snapshot; guards use this so
   * demotion/suspension takes effect immediately, not at token expiry. */
  async activeRolesOf(userId: string): Promise<string[] | null> {
    const rows = await this.db.query<{ code: string | null }>(
      `SELECT r.code
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
        WHERE u.id = $1 AND u.status = 'active'
        ORDER BY r.code`,
      [userId],
    );
    if (!rows.length) return null;
    return rows.map((r) => r.code).filter((code): code is string => Boolean(code));
  }

  async rolesOf(userId: string): Promise<string[]> {
    const rows = await this.db.query<{ code: string }>(
      'SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1 ORDER BY r.code',
      [userId],
    );
    return rows.map((r) => r.code);
  }

  /**
   * The signed-in user's own profile (account page). A profile row may not
   * exist yet — an administrator-issued account, or a registration that gave
   * no display name — so the answer carries nulls for the profile fields
   * rather than pretending a name exists, and the first save creates the row.
   * Email and roles are read-only here: changing either is an administrative
   * act, not a profile edit.
   */
  async profileOf(userId: string): Promise<ProfileRecord> {
    const rows = await this.db.query<ProfileRow>(
      `SELECT u.email, u.locale_code, p.display_name, p.handle, p.bio,
              p.country_code, p.units, p.is_public
         FROM users u
         LEFT JOIN user_profiles p ON p.user_id = u.id
        WHERE u.id = $1 AND u.status = 'active'`,
      [userId],
    );
    const r = rows[0];
    if (!r) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    return {
      userId,
      email: r.email,
      roles: await this.rolesOf(userId),
      localeCode: r.locale_code,
      displayName: r.display_name,
      handle: r.handle,
      bio: r.bio,
      countryCode: r.country_code,
      units: r.units ?? 'metric',
      isPublic: r.is_public ?? false,
    };
  }

  async updateProfile(userId: string, patch: ProfilePatch): Promise<ProfileRecord> {
    const current = await this.profileOf(userId);
    const displayName = (patch.displayName ?? current.displayName ?? '').trim();
    if (!displayName) {
      /* user_profiles.display_name is NOT NULL; without a name there is no
         row to create, and inventing one would put words in the user's
         mouth. The client asks for the name first. */
      throw new ConflictException({
        code: 'DISPLAY_NAME_REQUIRED',
        message: 'A display name is required before the profile can be saved',
      });
    }
    const handle =
      patch.handle?.trim().toLowerCase() ||
      current.handle ||
      `${
        displayName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 30) || 'user'
      }-${userId.slice(0, 8)}`;
    try {
      await this.db.query(
        `INSERT INTO user_profiles
           (user_id, display_name, handle, bio, country_code, units, is_public)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (user_id) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           handle = EXCLUDED.handle,
           bio = EXCLUDED.bio,
           country_code = EXCLUDED.country_code,
           units = EXCLUDED.units,
           is_public = EXCLUDED.is_public,
           updated_at = now()`,
        [
          userId,
          displayName.slice(0, 80),
          handle.slice(0, 40),
          patch.bio === undefined ? current.bio : patch.bio?.trim().slice(0, 500) || null,
          patch.countryCode === undefined
            ? current.countryCode
            : patch.countryCode?.trim().toUpperCase().slice(0, 2) || null,
          patch.units ?? current.units,
          patch.isPublic ?? current.isPublic,
        ],
      );
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException({
          code: 'HANDLE_TAKEN',
          message: 'That handle is already taken',
        });
      }
      throw error;
    }
    if (patch.localeCode !== undefined) {
      await this.db.query('UPDATE users SET locale_code = $2, updated_at = now() WHERE id = $1', [
        userId,
        patch.localeCode?.slice(0, 10) || null,
      ]);
    }
    return this.profileOf(userId);
  }

  async touchLogin(userId: string): Promise<void> {
    await this.db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [userId]);
  }

  private async find(where: string, param: string): Promise<UserRecord | null> {
    // Row shape from the generated schema types; created_at stays string because
    // the SQL casts it (::text) to keep the API record's ISO string.
    const rows = await this.db.query<
      Pick<Selectable<Users>, 'id' | 'email' | 'password_hash' | 'status' | 'locale_code'> & {
        created_at: string;
      }
    >(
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
