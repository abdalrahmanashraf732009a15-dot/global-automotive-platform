# Security

- Never commit secrets. `.env` is ignored. Use `.env.example` for names only.
- Passwords are hashed with Argon2id (19 MiB, 2 passes, 1 lane). Refresh tokens are random, stored only as SHA-256 hashes, sent in an HttpOnly, Secure, SameSite=Lax cookie limited to `/auth`, and rotated on every use. Reusing an old token revokes the whole session family.
- The API sets helmet headers, allows only the configured web origins, and rate limits every client (login has its own stricter limit).
- Logs redact the authorization header and cookies. A test checks that passwords and tokens never appear in logs.
- Report a vulnerability privately to the repository owner. Do not open a public issue.
