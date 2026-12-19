# Migration numbering

Every migration number in this repository is reserved before it is written. Two branches that both
claim the same number cannot both merge: the second one to arrive renumbers, and renumbers before it
is reviewed, not after.

This file is the register. Order 022 fixed the reservations below; order 016 fixed the rule that a
new migration needs a written plan in its pull request description before it is run; order 046
recorded the WP21 numbers and the state of `0017`-`0021`.

## Reserved numbers

| Number | Work package  | What it adds                                          | State                                             |
| ------ | ------------- | ----------------------------------------------------- | ------------------------------------------------- |
| 0013   | WP14          | currencies                                            | in use                                            |
| 0014   | WP15          | contact_users                                         | in use                                            |
| 0015   | WP17          | outreach                                              | in use                                            |
| 0016   | WP22          | translations                                          | in use                                            |
| 0017   | —             | —                                                     | reserved (D12/D18, owner approval)                |
| 0018   | —             | CC-BY-SA enforcement                                  | in use (`0018_cc_by_sa_rejected.sql`)             |
| 0019   | —             | image cleanup                                         | in use (`0019_image_cleanup.sql`)                 |
| 0020   | —             | —                                                     | reserved (D12/D18, owner approval)                |
| 0021   | —             | —                                                     | reserved (D12/D18, owner approval)                |
| 0022   | WP21          | parts and service centres                             | approved (order 042)                              |
| 0023   | WP21          | verification for the WP21 tables                      | approved (order 046)                              |
| 0024   | 046 §6        | manufacturers provenance                              | in use (`0024_manufacturers_provenance.sql`)      |
| 0025   | WP28          | push_tokens, notification_preferences                 | in use (`0025_push_notifications.sql`)            |
| 0026   | 048           | manufacturers source required                         | approved (order 048)                              |
| 0027   | 056 §WP42     | legacy seed rows back to unverified                   | in use (`0027_seed_backfill.sql`)                 |
| 0028   | WP44          | parts expansion                                       | in use (`0028_parts_expansion.sql`)               |
| 0028   | WP44          | fitment provenance and dedupe                         | in use (`0028_parts_expansion.sql`)               |
| 0029   | WP59          | AI images marked not displayed                        | reserved, held by #246                            |
| 0030   | WP61          | parts for the Egypt catalogue                         | reserved, held by #243                            |
| 0031   | WP58          | vehicle_models provenance (catalogue)                 | in use (`0031_vehicle_models_provenance.sql`)     |
| 0032   | —             | —                                                     | withdrawn — `0031` owns these columns             |
| 0033   | WP66          | garage                                                | reserved                                          |
| 0034   | WP67          | favourites                                            | reserved                                          |
| 0035   | WP68          | notifications                                         | reserved                                          |
| 0036   | WP69          | preferences                                           | reserved                                          |
| 0037   | WP82          | variants                                              | reserved                                          |
| 0038   | —             | released (WP50 moved to 0041)                         | reserved, unused (order 068)                      |
| 0039   | WP43          | vehicle_models approval guard                         | in use (`0039_vehicle_models_approval_guard.sql`) |
| 0040   | —             | held by #252                                          | reserved, held by #252                            |
| 0041   | WP50          | seats, doors, top speed on the config                 | in use (`0041_vehicle_figures.sql`)               |
| 0042   | 068 §4 / #242 | asset_licenses.license_scope: the 2D/3D licence split | in use (`0042_licence_scope.sql`, order 068)      |
| 0043   | WP43          | a verified row that changes its facts goes back to `unverified` | in use (`0043_verified_row_edit_demotes.sql`) |

In one line, as the orders state it:

```
0016 = WP22 translations (in use) · 0017-0021 reserved (D12/D18, owner approval) · 0022 = WP21 (approved) · 0023 = WP21 verification (approved, order 046) · 0024 = manufacturers provenance (in use) · 0025 = WP28 push notifications (in use) · 0026 = manufacturers source required (order 048) · 0027 = M1-debt backfill (in use) · 0028 = WP44 parts expansion (in use) · 0029 = WP59 images (#246) · 0030 = WP61 parts (#243) · 0031 = WP58 provenance (in use) · 0032 = withdrawn (0031 owns the columns) · 0033 = WP66 garage · 0034 = WP67 favourites · 0035 = WP68 notifications · 0036 = WP69 preferences · 0037 = WP82 variants · 0038 = released, unused (order 068) · 0039 = WP43 approval guard (in use) · 0040 = #252 · 0041 = WP50 vehicle figures (in use) · 0042 = #242, 068 §4 licence scope (in use) · 0043 = WP43 verified-row edit demotion (in use)
```

`0018` and `0019` are in the list because the files exist on `feat/vision-phase-a`: the CC-BY-SA
enforcement and the image cleanup landed there, and a number that has a file is never reused. `0017`,
`0020` and `0021` have no file and no approved work package, so they stay reserved. `0024` is
manufacturers provenance, claimed by order 046 §6 before it was written and now on
`feat/vision-phase-a`. `0025` is WP28's push notifications, claimed in the
order that asked for the work (042/044) and written as `0025_push_notifications.sql`; `0020` is also
held by `feat/password-reset`, which will renumber to a reserved-and-approved number when it merges.

`0031` is WP58's: the provenance columns on `vehicle_models` for the 300-model Egyptian catalogue.
The same columns were once written twice, as `0031` on `#235` (WP41/42) and as `0032` on the WP58
catalogue branch. Order 068 settled it: `#235` closed, the catalogue package owns the columns, and
it carries them as `0031`. **`0032` is withdrawn** — it is not free for reuse, because a number
that once had a file is never reused, but no branch may write it. The order's `0029` (images) and
`0030` (parts) stay reserved.

`0027` is the next free number after `0026`: order 056 (WP42) took it for the M1-debt backfill
rather than reusing a number another open branch holds. A branch that later wants a number above
`0027` reserves it here first, in the same change that creates the file.

`0041` is WP50's. Order 066 reserved `0038` for it after the fix first took `0030`: order 062's fix
needed a migration for seats, doors and top speed on `vehicle_configurations`, and `0030` was already
WP61's on an open branch (#243). Order 068 then moved it again, because the register has to read in
ascending order: #250 carries `0031` and `0039`, #252 carries `0040`, so `0041` is the next number
free above them and `0038` stays reserved and unused. The file is `0041_vehicle_figures.sql`; no
`0030_vehicle_figures.sql` or `0038_vehicle_figures.sql` was ever pushed past one run.
`0029`–`0037` are held as the table says: #246, #243, #235 and the order 066 work packages.

`0028` is WP44's: order 056 assigned it to the parts and fitment provenance work, rule 16 keeps it
off every branch but WP44's, and it is the number `0028_parts_expansion.sql` carries.

`0039` is WP43's: `vehicle_models` joins `fn_approve_verified`'s allowed list and the approval
guard `vdv_require_approval`, so a catalogue model can no longer be flipped to `verified` by a plain
`UPDATE` (order 066, Part 7). It stacks on `0031` — it re-creates the function `0023` wrote and
attaches the guard `0012` defined to the table whose columns `0031` added — so it lands after `0031`
or not at all.

## The rules that go with the register

1. **A number belongs to one work package.** `0013` is WP14's and to nothing else. Any other branch
   that has created a `0013_*.sql` renumbers before it is reviewed, and updates its own plan and its
   own references in the same change.
2. **A number outside the approved range needs the owner's explicit approval.** Orders 012 to 016
   allowed `0013`-`0016`. `0022` and `0023` were approved for WP21 by orders 042 and 046.
3. **Every migration carries a plan in its pull request description before it runs**: What, Why,
   Dependencies, Rollback, Estimated rows, Tested on. Order 016 fixed that shape, following the way
   `0010` was done.
4. **Every migration has a tested rollback.** `pnpm db:rollback:test` migrates up, down and up again
   and refuses unless the schema fingerprint matches.
5. **A number is never reused.** A withdrawn migration leaves its number behind rather than freeing
   it, so a reference to "0014" means the same thing in every report ever written.

## Where a new reservation is recorded

Add the row to the table above and one line to
[`docs/architecture/decisions.md`](architecture/decisions.md), in the same change that creates the
migration. The register is the index; the decision log carries the reason.
