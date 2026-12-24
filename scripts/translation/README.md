# Translation pipeline (WP22)

Arabic for the catalogue, cached so the same sentence is translated once.

```
glossary.json          Arabic terminology: 149 automotive terms + 58 names that stay Latin
memory/en-ar.json      115 sentences a person wrote: the manual path
translator.ts          providers, the cache, and the CLI
sample.ts              the 200-configuration sample and the only database write
../../packages/db/migrations/0016_translations.sql   translation_cache
../../packages/db/src/translation-cache.ts           the cache as a read-through store
../../docs/evidence/translation/sample-200.json      the committed sample
```

## What runs, and what it costs

Nothing here is paid, and nothing calls a network service unless someone turns it on.

| provider           | when it runs                                                               | cost |
| ------------------ | -------------------------------------------------------------------------- | ---- |
| `manual`           | the sentence is in `memory/en-ar.json` — a person wrote that Arabic        | none |
| `glossary`         | the sentence is not in the memory: composed from `glossary.json`           | none |
| `google-translate` | only with `GOOGLE_TRANSLATE_API_KEY` **and** `TRANSLATION_ALLOW_PAID=true` | paid |

The order forbids paid services, and no Google Translate key is stored for this project, so
the Google path is **off**: the provider exists, refuses with a message that names both
variables, and the pipeline runs on `agent-generated` then `glossary`. That is the manual path
the order allows for exactly this case.

`agent-generated` is the honest label: an AI agent wrote every sentence in the memory, and no
person has read or signed one off. `manual` stays in the column's allowed values for the day a
person writes an entry; nothing in this repository can claim it yet.

`glossary` is mechanical on purpose. It rewrites known phrases and number-with-unit patterns
(`8-Speed` → `8 سرعات`, because Arabic puts the number after the noun) and leaves every token
it does not know in Latin script, listed in `untranslated_tokens`. It never invents an Arabic
word for a term it does not have: a visible gap is something a reader can act on, a wrong
Arabic word that looks authoritative is not.

## The cache

`translation_cache` (migration `0016`, WP22's number in `docs/migrations-numbering.md`) holds
one row per `(entity_type, entity_key, field, target_locale)`. Two lookups run before any
provider:

1. **the unit** — this configuration's this field, already translated: reuse it;
2. **the sentence** — `source_hash` (`sha256` of the trimmed source text) and target locale:
   reuse that translation and record `reused_from`.

The second is the one that matters. "Petrol" arrives from forty configurations; without it the
catalogue gets forty renderings. It only works if the writer inserts as it goes: the sample
upserts one row per unit, so a unit sees the rows written before it. The sample shows it
working: 200 units, 104 distinct sentences, **96 rows carrying `reused_from`**.

Every row carries `source_id` and `verification_status` (order 012). `verification_status` is
`unverified`: a machine-composed or agent-written sentence is not a checked one. `'verified'`
is **refused** by `ck_translation_cache_verified_needs_the_door` until `fn_approve_verified`
(0012, D3) covers this table — verification has one door in this schema, and this migration
does not edit a shipped migration to open a second.

## Commands

```bash
pnpm translate --text "8-Speed Automatic Transmission"   # one sentence, no database
pnpm translate --check                                   # glossary and memory integrity
pnpm translate --sample 200                              # rebuild the committed sample
pnpm translate --sample 200 --write                      # and put it in translation_cache
pnpm translate --stats                                   # cache counts, needs DATABASE_URL
pnpm test:translation                                    # 11 tests; the cache ones need a database
```

`--sample` writes `docs/evidence/translation/sample-200.json`, and a test fails if that file
no longer matches what the pipeline produces.

## The sample, and why it is 200 units rather than 200 rows of cars

The order asks for 200 configurations. The committed catalogue
(`data/vehicles/<make>/<model>.json`) holds **82 vehicle configurations**, and inventing 118
more to reach a round number is the fake data order 012 forbids. So the sample translates
**200 configuration strings from all 82 real configurations**: a unit is (configuration,
field), round-robin so every configuration contributes. All 82 publish at least one
translatable string, so all 82 are in the sample, and no prose is invented for anyone.

Only fields a reader reads are translated: `engine_description`, `transmission`, `drivetrain`,
`fuel_type`, `body_style`, `electrification`, `power_basis`, `torque_basis`. Machine codes
(`transmission_code` `6at`, `drivetrain_code` `4wd`) and trim names (`DC-GL 2.7L- 4X4 AT`) are
identifiers, not prose: they stay as published, which is also the owner's rule that brand and
model names stay in Latin script inside Arabic UI.

Every row carries the source URL and retrieval date of the English it translates, copied from
the dataset field's own citation, so a reviewer can walk from an Arabic sentence back to the
page it came from. The `data_sources` and `asset_licenses` rows behind those citations are
written as a _reading_, not a grant: `proprietary-source`, commercial use **not** allowed,
modification not allowed, redistribution not allowed, attribution required and named. A
manufacturer's specification page grants none of those rights, and a row that said otherwise
would be an invented licence.

## Where the tests run

`pnpm test:translation` runs 11 tests. The five that need a database (the migration, the
constraints, idempotency, and the down/up round trip) run inside the **Database** job, because
`packages/db`'s `test:rollback` script chains them — `ci.yml` is frozen by the order, so the new
assertions ride the existing `pnpm db:rollback:test` step instead of adding a step. The rest are
pure and run anywhere.
