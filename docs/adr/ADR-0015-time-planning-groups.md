# ADR-0015: Work runs in seven parallel groups, and no duration is stated that was not measured

**Deciders:** the supervisor (how the programme is organised); the owner for what he is told about timing.
**Related:** none of the data ADRs; this one governs how the other work packages are planned and reported.

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 14), on the owner's 15 decisions.

## Context

Estimates in this project have a history of being wrong in the same direction. Comparison was estimated at 4 to 6 days and the garage at 4 to 7; the product was put at "about 60% complete, about 45% launch-ready" in an estimate that measured nothing. Those numbers were honest attempts, and they still cost trust when they slip.

The owner has asked repeatedly for "what's left" in plain terms, and the governing order now forbids inventing durations. The alternative - a single sequential plan with dates - is what produces the false numbers.

## Decision

1. **Seven groups, A to G, run in parallel** rather than one sequential chain. Parallel groups are what makes the work fit the time available without compressing the review.
2. **No duration is stated that was not measured.** An ADR, a report or a message may say what is done, what is next and what blocks it. It may not say "three days" unless three days of that work were observed.
3. **Progress is reported as evidence:** merged or open PRs, test counts, logs, screenshots. A percentage of completion is not a status.
4. **A blocked group does not stop the others.** Work moves to the next group, which is the rule the owner gave on 2026-12-08 ("اللي مش هتقدر تحمله سيبه وشوف اللي بعده").
5. **When a date is unavoidable** (an external deadline, a launch window), it is labelled as a target the owner set, not as an estimate the project made.

## Consequences

- Planning stops producing numbers that turn out to be wrong, and starts producing a list of finished work.
- The owner loses the comfort of an ETA, which he has asked for before. The answer is a state, not a date: what is green, what is open, what is blocked.
- Parallel groups multiply the review load, because seven branches are open at once. The merge discipline (WP1 only in M0) is what keeps that manageable.
- The mapping between the seven groups and the eight work packages of order 005 is not recorded in the order's text available to this repository. The work packages are the unit of delivery; the groups are the unit of planning, and the correspondence has to be written down before anyone reports against the groups.

## What this ADR does not decide

- What each of the seven groups contains. The order names them A to G and does not enumerate them in the text this ADR had.
- Whether the groups survive M0, or are replaced by the M1 to M9 milestones.

## Source

Order 005 of 2026-12-12, §3 WP3 row 14 ("الوقت: 7 مجموعات (A–G) بالتوازي، مفيش مدة وهمية"). Repository facts for the earlier estimates: the comparison and garage figures in the 2026-12-08 scope and the product-completion estimate in the programme notes. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
