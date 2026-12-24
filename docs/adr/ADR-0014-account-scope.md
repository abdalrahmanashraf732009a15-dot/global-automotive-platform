# ADR-0014: Accounts do favourites, comparison, saved 3D designs and inquiries; ratings, comments and messages wait

**Deciders:** the owner (what the product offers); implemented by the engineering side.
**Related:** ADR-0010 (inquiries are contact requests), ADR-0017 (a saved design is a row in `designs_3d`), ADR-0012 (accounts are why the privacy policy matters).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 13), on the owner's 15 decisions. One item in it, comparison, contradicts an earlier owner decision; see Consequences.

## Context

Accounts already exist in the code: `users`, `roles`, `user_roles`, `auth_sessions` (migration 0002), Argon2id hashes, rotating refresh sessions, a `/account` page and a `create-user` script. Public registration has never been opened; the 2026-12-08 scope keeps it closed until the account, recovery and sending cycle has been reviewed, with password reset as a precondition.

What an account is _for_ has to be decided before the pages that depend on it are built, because the deferred features are the expensive ones.

## Decision

1. **In scope now:** favourites (a vehicle or a part), comparison of selected vehicles, saving a 3D design, and an inquiry that belongs to the account.
2. **Out of scope for now:** ratings, comments, and messages between users. They need moderation, abuse handling and a notification path that do not exist, and the 2026-12-08 scope keeps messages and comments out.
3. **An account is not required to browse.** Every catalogue page, search and detail view works signed out; an account adds saving, not access.
4. **Deferred features are not stubbed.** No empty ratings block, no comment box that posts nowhere. A deferred feature is absent from the interface.
5. **Registration stays closed** until the account and recovery cycle is reviewed, and password reset ships before it opens.

## Consequences

- The account surface stays small enough to finish and to test: four features, one page, one session model.
- **Comparison is the one item that disagrees with an earlier owner decision.** On 2026-12-08 the owner's pasted scope deferred comparison and the garage until after the first launch, and had the garage link removed; order 005 of 2026-12-12 lists comparison inside the basic account scope. The later order does not settle a disagreement with an earlier owner answer, so both stand: comparison is recorded as in scope by this order and as deferred by the owner's own decision, and the owner's word decides. The pages exist today (`/cars/compare`, `/garage`), which makes this a display decision, not a build one.
- Ratings and comments will need a moderation queue (ADR-0016) and a policy before they are designed, which is why they are named as deferred rather than planned.
- Because registration is closed, the features in scope can ship and be tested through the `create-user` path without opening the door.

## What this ADR does not decide

- Whether comparison is live or hidden at the first launch. The owner decides; the 2026-12-08 deferral is the earlier answer.
- Whether an account can be deleted by its owner, and what happens to saved designs when it is.
- Whether favourites are public or private.

## Source

Order 005 of 2026-12-12, §3 WP3 row 13 ("الحسابات: أساسي (مفضلة + مقارنة + حفظ 3D + استفسارات)، مؤجل (تقييمات، تعليقات، رسائل)"); the owner's 2026-12-08 launch scope (comparison and garage deferred, registration closed, password reset as a precondition); repository facts: migration 0002, `apps/api/src/auth`, and the `/cars/compare` and `/garage` routes. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
