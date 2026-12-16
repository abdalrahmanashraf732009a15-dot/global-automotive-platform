# ADR-0011: Two interface languages, one technical glossary, and data that keeps its own language

**Deciders:** the owner (the interface and the wording are his), implemented by the engineering side.
**Related:** ADR-0006 (search has to cross the two scripts), ADR-0002 (a name in Arabic exists only where a source gives it).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 10), on the owner's 15 decisions.

## Context

Arabic is the default locale (D-02-06), the interface is bilingual, and the site is aimed at Egypt first. Two different things get confused when "translation" is discussed, and the confusion produces bad data:

- **Interface strings** are the project's own words: buttons, headings, empty states. They are written twice, in `apps/web/messages/ar.json` and `apps/web/messages/en.json`, and the owner has already moved colloquial Arabic to Modern Standard Arabic for the public pages.
- **Data values** are what a source published: a model name, a trim code, a specification, a price. They are not the project's to translate.

`docs/i18n/automotive-glossary.md` already encodes the second half: brand, model, generation, trim, part-brand and unit terms stay in Latin script inside Arabic sentences, isolated with `bdi` or `dir="ltr"` so they cannot break a right-to-left line, and no transliteration is written.

## Decision

1. **Every interface string exists in both languages,** in the two message files. A missing key fails the build rather than falling back silently.
2. **Data keeps its original language.** A model or part name is stored and shown as the source wrote it. `name_ar` is filled only when a source provides an Arabic name; otherwise it stays `null` and the Latin name is shown.
3. **No transliteration and no machine translation of a name.** مرسيدس is not written for Mercedes-Benz; the Latin term is inserted into the Arabic sentence.
4. **The glossary is the gate.** `docs/i18n/automotive-glossary.md` lists the terms that must stay Latin, and a new Latin token in an Arabic string is allowed only by adding it there.
5. **Bidi isolation is mandatory** for every Latin token inside an Arabic string, and the check runs in CI, not in review.
6. **A technical dictionary is maintained** for automotive terms that do have an accepted Arabic equivalent (for example category names), so the same Arabic word is used everywhere instead of three variants.

## Consequences

- The Arabic interface reads as Arabic with Latin proper nouns, which is how the market writes them, and the right-to-left layout cannot be broken by a name.
- Missing Arabic data is visible rather than invented. A card with a Latin name in the Arabic interface is correct, not a gap to fill by guessing.
- Two message files and a glossary have to stay in step. The build enforces the first; a review enforces the second.
- Search has to work across the two scripts, which is ADR-0006's problem and the reason the synonym dictionary exists.
- Any future locale is a new message file and a new glossary column, not a change to the data model.

## What this ADR does not decide

- Whether the project may ever write an Arabic name itself from a non-Arabic source. Today: no, because that would be an invented value.
- Which automotive terms have an accepted Arabic equivalent and which do not. The dictionary grows by review.
- The final wording of any interface string; the owner approves the site's language.

## Source

Order 005 of 2026-12-12, §3 WP3 row 10 ("الترجمة: واجهة AR/EN + قاموس تقني، البيانات الأصلية بلغتها"). Repository facts: `apps/web/messages/ar.json` and `en.json`, `docs/i18n/automotive-glossary.md`, and D-02-06 in `docs/DECISIONS-STAGE-02.md` ("Arabic is the default locale"). The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
