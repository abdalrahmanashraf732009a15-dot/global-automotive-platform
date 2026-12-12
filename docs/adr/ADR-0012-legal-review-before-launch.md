# ADR-0012: Free drafts now, an Egyptian lawyer's review before any public launch

**Deciders:** the owner. The review is a paid service and the launch is his decision, so this ADR is DRAFT.
**Related:** ADR-0014 (accounts collect personal data), ADR-0010 (contact requests collect it too), ADR-0008 and ADR-0009 (two processors the policy must name).

## Status

DRAFT - blocked on an owner decision: the review costs money, and order 005 §0.4 sets the budget at zero.

## Context

The site has a privacy page and a terms page written inside the project (`apps/web/src/app/[locale]/privacy` and `/terms`), and no legal review of either. That was defensible while the site was a private demo. It stops being defensible the moment accounts, e-mail addresses and contact requests are real.

What is at stake is Egyptian law: personal data is governed by the Personal Data Protection Law 151 of 2020, which is not advice this project can give itself. The site also names processors (Cloudflare for files, the database host, the deployment host), sets cookies for sessions, and publishes prices and specifications about third-party brands. Each of those is a paragraph a lawyer has to read.

Two things are true at once: the drafts are free and useful now, and the review is a cost the owner has not agreed to. This ADR records both rather than pretending the gate is closed.

## Decision (proposed)

1. **Free public templates are used for the drafts** of the privacy policy and the terms, adapted to what the site actually does: which data is collected, where it is stored, who processes it, how long it is kept, and how a person asks for it to be deleted.
2. **No public launch without a review by an Egyptian lawyer.** The review covers the privacy policy, the terms, the account and recovery flow, the contact and report forms, and the processor list.
3. **The review is a launch gate, not a document task.** It is added to the pre-launch checklist next to registration being opened (which the 2026-12-08 scope keeps closed until the account and recovery cycle is reviewed).
4. **The drafts state what they are.** Until the review happens, no page claims legal compliance.

## Consequences

- The site can be built and reviewed internally without a lawyer, and the drafts give the reviewer something concrete to correct.
- The launch gate stays shut until the owner decides to pay for the review. That is the honest state and it is recorded here so nobody reads the gate as passed.
- The processor list has to stay current: R2 (ADR-0008) and the database host (ADR-0009) are named, and adding a service later means updating the policy in the same change.
- Data minimisation becomes a design constraint, not a preference: a field nobody needs is a field the policy has to justify.

## What this ADR does not decide

- Which lawyer, and what the review costs.
- Whether the review covers the 3D studio, the marketing material or the mobile experience separately.
- The retention periods, which the policy has to state and the owner has to choose.

## Source

Order 005 of 2026-12-12, §3 WP3 row 11 ("القانون: مسودات مجانية + مراجعة محامي مصري قبل الإطلاق"), with §0.4 (no paid service, zero budget) as the reason the review is not committed here. Repository facts: the existing `/privacy` and `/terms` pages and the processor list implied by WP2. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
