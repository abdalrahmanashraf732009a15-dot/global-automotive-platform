# ADR-0022: a system actor for bootstrap, temporary until real accounts

Status: ACCEPTED by the project manager's Order 028 (2026-12-15). Date: 2026-12-15.

## Context

`media_assets.display_status = 'displayed'` is refused by `trg_media_display_guard` (migration 0019)
unless the row's licence passes `license_is_approved()`, and that function requires
`asset_licenses.verified_by` to be a real `users.id` (migration 0001). The same holds for every other
verified record in the database: `vdv_require_approval` (migration 0012) refuses a row marked
`verified` that was not approved through `fn_approve_verified` by a named actor.

The site has no user accounts yet. Registration is closed until stage 1, and the only `users` rows the
repository can create are the synthetic test users under `example.test`, which exist only in test and
development databases.

Order 027 (2026-12-15) made the database the source of truth for a picture's display state, so the
four records the owner had decided to show needed an approved licence — and therefore a verifier —
before they could be displayed at all.

## Decision

One inert system actor carries the bootstrap approvals:

- email: `system-bootstrap@vision.internal`
- status: `pending`, no password, no role, cannot sign in
- created by migration 0019 and by `packages/db/src/seed.ts`, both idempotent on the email

**Its scope is `asset_licenses` and nothing else** (order 073, decision 3). A licence is the owner's
own decision about a picture and the display gate needs it; a catalogue row, a configuration, a
product or a fitment is a fact about the world and needs a person who read the page. The database
cannot tell the two apart — `fn_approve_verified` accepts the actor everywhere it is allowed to
write — so the rule is enforced outside it, in `scripts/admin/verification-policy.ts`, and the gate
`scripts/admin/verify-review.ts` refuses a verified row the actor approved on any other table.

Every licence it approves carries this note, so the record says what it is:

> system bootstrap — no real user accounts yet. Replace when user signup ships (M2).

## Consequences

- The display gate is not weakened: a `displayed` row still needs an approved licence, a verifier, a
  date and a reason that names the licence. The verifier is a system row rather than a person, and it
  says so.
- The actor is temporary. When real accounts ship (M2), the owner's account becomes the verifier:
  update `asset_licenses.verified_by` (through `fn_approve_verified`), then delete this row. The
  migration's `-- Down Migration` already deletes it.
- No real person's email is used, so no real account can collide with it: `.internal` is not a
  deliverable domain.
- The alternative — leaving the owner's pictures `not_displayed` until accounts exist — was rejected:
  the owner decided on 2026-12-14 that the hero frame, the studio stage and the wheel cards are shown,
  and the database has to be able to record that decision.

## References

- `scripts/admin/verification-policy.ts` — the scope rule: `asset_licenses` only.
- `scripts/admin/verify-review.ts` — the gate that refuses a bootstrap approval anywhere else.
- `packages/db/migrations/0019_image_cleanup.sql` — the guard, the rows and this actor.
- `packages/db/src/seed.ts` — `seedPictures()`, which re-asserts the same rows from the registry.
- `docs/architecture/image-licensing.md` §9 — the display gate and the order-027 split.
- Order 028 (2026-12-15) — the name, the note text and the requirement for this ADR.
