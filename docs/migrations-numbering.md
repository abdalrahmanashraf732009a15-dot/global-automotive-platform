# Migration numbering

Every migration number in this repository is reserved before it is written. Two branches that both
claim `0013` cannot both merge: the second one to arrive renumbers, and renumbers before it is
reviewed, not after.

This file is the register. The owner's order 022 fixed the reservations below; order 016 fixed the
rule that a new migration needs a written plan in its pull request description before it is run.

## Reserved numbers

| Number | Work package | What it adds             |
| ------ | ------------ | ------------------------ |
| 0013   | WP14         | currencies               |
| 0014   | WP15         | contact_users            |
| 0015   | WP17         | outreach                 |
| 0016   | WP22         | translations             |
| 0017   | —            | image cleanup            |
| 0018   | —            | CC-BY-SA enforcement     |
| 0024   | 046 §6       | manufacturers provenance |

`0019` is the image cleanup already on `feat/vision-phase-a`. `0023` is reserved for WP21, whose
branch holds `0022`; `0024` is the first number free after it, claimed here before it was written.

In one line, as the order states it:

```
0013 = WP14 currencies · 0014 = WP15 contact_users · 0015 = WP17 outreach · 0016 = WP22 translations · 0017 = image cleanup · 0018 = CC-BY-SA enforcement
```

## The rules that go with the register

1. **`0013` belongs to WP14 and to nothing else.** It holds `currencies` and `exchange_rates`. Any
   other branch that has created a `0013_*.sql` renumbers before it is reviewed, and updates its
   own plan and its own references in the same change.
2. **`0017` and above need the owner's explicit approval.** Orders 012, 013, 014, 015 and 016 allow
   `0013`–`0016`; they do not allow `0017`+. `0017` and `0018` above are reserved, not approved to
   start.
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
