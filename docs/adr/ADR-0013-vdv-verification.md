# ADR-0013: Every record carries seven verification fields, and every change is audited

**Deciders:** the supervisor (the system); the owner for the rule that a value without a source is not a value.
**Related:** ADR-0002 (collection writes these fields), ADR-0004 (a fitment's certainty is one of them), ADR-0016 (who may change a status).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 12), on the owner's 15 decisions.

## Context

The project's worst failure mode is a plausible value nobody checked. The owner's rules address it from two sides: order 005 §0.7 ("ممنوع اختراع بيانات. أي حقل بلا مصدر = null + verification_status: 'unknown'") and the 2026-12-08 decision that a value becomes Verified only when two independent sources agree, with single-source values staying unverified next to their source and check date.

Columns for this already exist on the vehicle rows, and the licence gate uses the same idea. What M0 adds is that the rule becomes structural for every table, and that a status change leaves a trail.

## Decision

1. **Seven fields on every data record:**
   1. `verification_status` - `unknown`, `possible` or `verified`.
   2. `source_url` - where the value came from.
   3. `source_name` - which publisher that is.
   4. `collected_at` - when the project read it.
   5. `verified_at` - when the second source confirmed it, `null` until then.
   6. `reviewer_notes` - what the reviewer had to say.
   7. `confidence_level` - 0 to 100, carried on the audit row that set the current status.
2. **`null` means unknown, not missing.** A record with no source is not written; a field with no value is `null` and its record is at most `possible`.
3. **A status change is appended, never overwritten.** `verification_audit` records table, record id, old status, new status, confidence, reviewer, reason and time, indexed on `(table_name, record_id, at DESC)`.
4. **`verified` requires two independent sources.** Independence is by publisher, not by URL: two pages of the same site are one source.
5. **A downgrade is a normal event.** A value can go from `verified` back to `possible` when a source changes or is withdrawn, and the audit row says why.
6. **The report is generated, not written.** `scripts/verify-data.ts` counts `verified`/`possible`/`unknown` per table, flags confidence below 50, and writes `docs/reports/data-verification-report.md`. A table that does not exist yet is reported as not present rather than crashing the run.

## Consequences

- Every import path has seven more fields to fill, and an import that skips them is incomplete by definition.
- The audit table grows without bound. It is append-only on purpose; pruning is a later decision, not an accident.
- Reviewing becomes a queue with a history, which is what makes a reviewer's work checkable.
- Doubtful values can be hidden from public view without being deleted, which is the behaviour the owner asked for on 2026-12-08.
- A record whose `verified_at` is null is displayable only as unverified; the product has to say so where it shows the value.

## What this ADR does not decide

- Who reviews, and how often. Roles come from ADR-0016.
- Whether `confidence_level` is entered by a reviewer or computed from the sources.
- How long audit rows are kept.

## Source

Order 005 of 2026-12-12, §3 WP3 row 12 ("التحقق: VDV System (7 حقول لكل سجل)") and §5 WP5 (the `verification_audit` table and `scripts/verify-data.ts`); order §0.7; the 2026-12-08 two-source rule. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
