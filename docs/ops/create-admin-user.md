# Create an admin user

> **خلاصة عربية:** كيف تنشئ مستخدم أدمن: حساب اختبار جاهز على قاعدة تطوير، أو إنشاء يدوي بالهاش والدور على أي قاعدة، وكيف تتأكد.

## On a dev/test database (fastest)

```bash
set -a; . ./.env; set +a
node apps/api/scripts/seed-test-users.mjs
```

Creates `admin@example.test` (admin), `moderator@example.test` (moderator) and two
plain users with random passwords printed once to the console. Re-running keeps
existing passwords. The script refuses URLs that do not look like dev/test.

## On any database (a real admin you choose)

```bash
set -a; . ./.env; set +a
# 1. hash a password (argon2id, the same parameters as the API)
node -e "const a=require('argon2');a.hash(process.argv[1],{type:a.argon2id,memoryCost:19456,timeCost:2,parallelism:1}).then(console.log)" 'YOUR-PASSWORD-HERE'
# 2. create the user with that hash (paste it where shown)
psql "$DATABASE_URL" -c "insert into users (email, password_hash, status) values ('you@example.com', '<paste-hash>', 'active') returning id;"
# 3. give the admin role
psql "$DATABASE_URL" -c "insert into user_roles (user_id, role_id) select u.id, r.id from users u, roles r where u.email='you@example.com' and r.code='admin';"
```

Expected: step 2 returns one uuid; step 3 returns `INSERT 0 1`. Then sign in at
`/ar/login`; an admin sees the admin console at `/ar/admin`.

## Verify

```bash
psql "$DATABASE_URL" -c "select u.email, array_agg(r.code) from users u join user_roles ur on ur.user_id=u.id join roles r on r.id=ur.role_id where u.email='you@example.com' group by 1;"
```

Expected: `you@example.com | {admin}`.
