# ADR-0016: One admin dashboard with fifteen sections and three roles

**Deciders:** the supervisor (the dashboard); the owner for who may hold a role.
**Related:** ADR-0013 (the review queue works the verification status), ADR-0010 (contact requests are worked here), ADR-0004 and ADR-0005 (the records being reviewed).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 15), on the owner's 15 decisions, with two naming gaps recorded in Consequences.

## Context

Admin surface today is four pages under `apps/web/src/app/[locale]/admin`: an overview, `moderation`, `parts` and `users`. Roles come from a `roles` table seeded in migration 0002 with `user`, `moderator` and `admin`, joined through `user_roles`; `apps/api/src/admin/admin-users.service.ts` reads and replaces a user's role set.

The work packages add records that need working on: verification statuses (ADR-0013), fitment claims (ADR-0004), service centres (ADR-0005), contact requests (ADR-0010), images and 3D licences (ADR-0003, ADR-0017). Without one place to do that, review happens in a database client, which leaves no trail.

## Decision

1. **One dashboard, fifteen sections.** Each section is a queue or an editor for one kind of record; each is permission-gated by role rather than by page.
2. **Three roles.** A visitor role, a reviewing role that may change content but not people, and an administrative role that may change people and settings. The names come from the existing table (`user`, `moderator`, `admin`) unless the owner renames them.
3. **Role checks are server-side and per action,** not per route. A hidden button is not a permission.
4. **Every status change made in the dashboard writes an audit row** (ADR-0013), so the trail exists wherever the change was made.
5. **No dashboard action sends anything external** in M0: no e-mail, no notification. A reply to a contact request is composed and recorded, not delivered, until ADR-0010's delivery question is answered.

## Consequences

- Review becomes a job someone can be given, with a history, instead of an ad-hoc database edit.
- **Two gaps are recorded rather than filled.** The order names fifteen sections and does not enumerate them in the text available here; the repository has four today. And the order says "three roles" without naming them, while WP4's `users.role` column allows four values (`user`, `editor`, `reviewer`, `admin`) and the existing `roles` table has three different ones (`user`, `moderator`, `admin`). The dashboard cannot be built against two role models, so the role model needs one decision before the sections that gate on it.
- Fifteen sections is a large surface for three roles. Most sections will be the same list-plus-detail pattern, or the cost will be visible in review time.
- Nothing here opens a public door: every section requires a signed-in user with a role, and registration is still closed.

## What this ADR does not decide

- The list of fifteen sections, and their order.
- The role names, and whether roles live in `roles`/`user_roles` (as today) or in `users.role` (as WP4 sketches).
- Whether an editor can publish, or only propose.

## Source

Order 005 of 2026-12-12, §3 WP3 row 15 ("الإدارة: Admin Dashboard 15 قسم + 3 أدوار"). Repository facts: `apps/web/src/app/[locale]/admin/*`, `apps/api/src/admin/admin-users.service.ts`, `packages/db/migrations/0002_auth_sessions_and_roles.sql` (roles `user`, `moderator`, `admin`), and WP4's `users` table in order 005 §4. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
