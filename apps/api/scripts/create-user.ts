/** Usage: pnpm --filter @gap/api create-user -- <email> [role]   (password is read from the CREATE_USER_PASSWORD env var, never from argv) */
import * as argon2 from 'argon2';
import { Pool } from 'pg';
import { ARGON } from '../src/auth/auth.service';
import { loadConfig } from '../src/config/env';

async function main(): Promise<void> {
  const [email, role] = process.argv.slice(2).filter((a) => a !== '--');
  const password = process.env.CREATE_USER_PASSWORD ?? '';
  if (!email || password.length < 12)
    throw new Error(
      'usage: CREATE_USER_PASSWORD=<12+ chars> create-user <email> [user|moderator|admin]',
    );
  const pool = new Pool({
    connectionString: loadConfig({ ...process.env, JWT_ACCESS_SECRET: 'x'.repeat(40) }).databaseUrl,
  });
  const hash = await argon2.hash(password, ARGON);
  const u = await pool.query<{ id: string }>(
    `INSERT INTO users (email, password_hash, status) VALUES ($1,$2,'active') RETURNING id`,
    [email, hash],
  );
  if (role)
    await pool.query(
      'INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = $2',
      [u.rows[0].id, role],
    );
  console.log(`created user ${u.rows[0].id}${role ? ` with role ${role}` : ''}`);
  await pool.end();
}
main().catch((e) => {
  console.error(String(e.message ?? e));
  process.exit(1);
});
