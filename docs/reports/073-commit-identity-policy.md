# Order 073 — who commits, and what a commit may say

**The project's agents are named identities, and history is not rewritten.** This records what
order 073 settled about commit authorship and about the branches it named.

## The identities

| Identity                                                 | What it is                                                                         | Where it appears                                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Instinct Agent** / **Instinct** (`agent@instinct.com`) | the project's official agents — the workers that write the commits on a branch     | the `author` and `committer` of every commit pushed to a feature branch                                        |
| **GitHub web-flow** (`noreply@github.com`)               | the identity GitHub itself uses when it creates a merge commit                     | the `committer` of a merge commit made through the pull-request merge API; the `author` is the owner's account |
| the owner's account (`abdalrahmanashraf732009a15-dot`)   | the repository owner, and the identity the merge API records as the merge's author | merge commits, and any commit the owner writes directly                                                        |

A local sandbox or placeholder identity — `sandbox`, `sim@local`, anything that names the machine
rather than an agent — is **not** an identity a commit may carry. A commit that carries one is a
commit whose author cannot be asked about it.

## What was fixed

`#255` had been rewritten once to remove a sandbox identity from its commits, and order 073 rules
that **no further rewrite happens to that branch**. The backup branch
`backup/255-pre-identity-fix` stays where it is; it is the record of the state before the fix.

Merging the moving base into a branch is **not** a rewrite: it adds a merge commit, keeps every
existing commit and its author, and needs no force push. That is what `#255` received when the base
moved with `#240` and `#242`, and its head moved from `7476c0ee` to `a1010981` as a result. An
approval names a SHA, so a head that moves needs a fresh approval — that is the normal cost, not an
exception.

## The rules, stated once

1. Commits are authored by **Instinct Agent** (`agent@instinct.com`).
2. Merge commits created through the pull-request API carry **GitHub web-flow** as committer.
3. **No commit from 18 Dec 2026 carries a sandbox or placeholder identity** — `sandbox`,
   `sim@local`, `build@local`, anything that names the machine rather than an agent. The date is
   part of the rule because the history before it still carries such identities, and rule 4
   forbids the rewrite that would clear them.
4. **No history rewrite**: no `git filter-branch`, no interactive rebase that rewrites pushed
   commits, no force push to `main` or to `feat/vision-phase-a`.
5. A branch that has to catch up with a moved base receives a **merge**, not a rebase.

## What this does not cover

- The commits already on `#250` from before this policy was recorded carry `Sim <sim@local>`. They
  are not `sandbox`, but they are not the official identity either. Correcting them means rebuilding
  that branch, which is a rewrite; it is the owner's call and it is not done here.
- Commit _content_ policy — what a commit may contain, what must leave the tree — is order 069 and
  `docs/reports/069-snapshots-external.md`, not this note.

## The identity as it stands (18 Dec 2026)

`agent@instinct.com` is the identity from here on, and it is the one the history uses: 280 commits
on `feat/vision-phase-a` carry it, the newest at 12:08 on 18 Dec.

An older set carries `@instinct.local` instead. Measured on the two branches under review:

| Branch                      | Commits with `@instinct.local` | Authors                                                           | Newest     |
| --------------------------- | ------------------------------ | ----------------------------------------------------------------- | ---------- |
| `feat/vision-phase-a`       | 34                             | `Instinct` 16, `Instinct Agent` 12, `Rook` 6                      | 2026-12-17 |
| `feat/m2-3d-catalogue-1000` | 68                             | `Instinct` 22, `Instinct Agent` 19, `Instinct agent` 21, `Rook` 6 | 2026-12-18 |

These are **agent identities, not sandbox identities**: they name an agent and an address, so the
author of the commit can still be asked about it. They predate the fixed spelling, and they stay
where they are — rewriting 34 and 68 commits to change an email is the rewrite rule 4 refuses, and
it would break every approval that names a SHA.

Seven commits written on 18 Dec were the exception: they carried `.local` after the fixed spelling
was already in the history. They were re-authored to `agent@instinct.com` by amending those seven
commits on the three feature branches — `#255`, `#250`, `#256` — and nothing on `main` or
`feat/vision-phase-a`. The heads moved as a result, which voids any approval that named the old
SHAs.

What rule 3 asks is measured from 18 Dec 2026, and it holds: no commit written from that date
carries a sandbox or placeholder identity.

What it does not hold for, and why: `feat/vision-phase-a` still contains `sim <sim@local>` 104
commits, `VISION build <build@local>` 40 and `Rook <rook@vision.local>` 49, all older than this
policy. Clearing them means rewriting the branch, which rule 4 forbids and which would break every
approval that names a SHA. So the bound is stated rather than implied: **satisfied from 18 Dec
2026 onward, not over the whole history.** A reviewer reading history before that date will find
placeholder identities, and they are the record of how the branch was built, not a breach of a rule
written afterwards.
