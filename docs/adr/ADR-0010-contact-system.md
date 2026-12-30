# ADR-0010: Contact, general inquiry and wrong-information reports are one internal system

**Deciders:** the supervisor (system shape); the owner for how a reply reaches the sender.
**Related:** ADR-0005 (a wrong address is reported through this system), ADR-0014 (an inquiry may belong to a signed-in account), ADR-0016 (the admin queue that works the requests).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 9), on the owner's 15 decisions.

## Context

The site has one real public contact route today, `apps/web/src/app/[locale]/contact/page.tsx`, and it is a page, not a system: nothing records what a visitor sent, so nothing can be answered, counted or followed up.

The 2026-12-08 scope decided two things that constrain the answer: the email outbox stays and no external email provider or credentials are used until a separate decision. A hosted helpdesk was rejected for the same reason a hosted search was (ADR-0006): another service, another account, another bill, for a volume that does not exist yet.

## Decision

1. **One table, `contact_requests`,** holding every inbound message whatever its kind.
2. **Three types:** `contact_us`, `general_inquiry`, `report_incorrect_info`. The third carries an optional link to the vehicle or part the report is about (`related_variant_id`, `related_part_id`), because a wrong specification is only fixable if the record is named.
3. **Four statuses:** `new`, `in_review`, `replied`, `closed`. That is the whole workflow; there is no assignment, priority or SLA field in M0.
4. **A request needs a name, an e-mail and a message.** `user_id` is nullable: a signed-in visitor's request may be linked to the account, an anonymous one is not.
5. **Internal notes stay internal.** `admin_notes` is never returned by a public endpoint.
6. **No external ticketing system and no provider credentials.** How a reply is delivered is not decided here; until it is, a reply is sent from the project's own channel and the status is set by hand.

## Consequences

- Every message is on the record, so the project can answer it and count it. That is the point of the table.
- Without a delivery decision, `replied` means "a human replied somehow", not "the system sent it". The status is therefore only as reliable as the person setting it.
- The report path gives ADR-0005's stale entries and ADR-0013's doubtful values a way to be corrected by the public, which is the cheapest verification source the project has.
- The queue needs a screen and a permission (ADR-0016); until then requests are read from the database.
- Personal data arrives here (name, e-mail, message), so ADR-0012's privacy policy has to cover it and the retention period has to be chosen.

## What this ADR does not decide

- How a reply reaches the sender: the outbox, a provider, or a person's own mailbox.
- Retention, and whether closed requests are deleted or kept.
- Rate limiting and abuse handling for the public form.

## Source

Order 005 of 2026-12-12, §3 WP3 row 9 ("التواصل: Contact System داخلي (3 أنواع، 4 حالات)") and §4 WP4 table 15 (`contact_requests`); the 2026-12-08 scope decision on the outbox and no external provider. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
