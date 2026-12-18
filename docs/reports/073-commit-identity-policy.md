# Order 073 — who commits, and what a commit may say

**The project's agents are named identities, and history is not rewritten.** This records what
order 073 settled about commit authorship and about the branches it named.

## The identities

| Identity                                                   | What it is                                                                         | Where it appears                                                                                               |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Instinct Agent** / **Instinct** (`agent@instinct.local`) | the project's official agents — the workers that write the commits on a branch     | the `author` and `committer` of every commit pushed to a feature branch                                        |
| **GitHub web-flow** (`noreply@github.com`)                 | the identity GitHub itself uses when it creates a merge commit                     | the `committer` of a merge commit made through the pull-request merge API; the `author` is the owner's account |
| the owner's account (`abdalrahmanashraf732009a15-dot`)     | the repository owner, and the identity the merge API records as the merge's author | merge commits, and any commit the owner writes directly                                                        |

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

1. Commits are authored by **Instinct Agent** (`agent@instinct.local`).
2. Merge commits created through the pull-request API carry **GitHub web-flow** as committer.
3. **No commit carries a sandbox or machine-local identity.**
4. **No history rewrite**: no `git filter-branch`, no interactive rebase that rewrites pushed
   commits, no force push to `main` or to `feat/vision-phase-a`.
5. A branch that has to catch up with a moved base receives a **merge**, not a rebase.

## What this does not cover

- The commits already on `#250` from before this policy was recorded carry `Sim <sim@local>`. They
  are not `sandbox`, but they are not the official identity either. Correcting them means rebuilding
  that branch, which is a rewrite; it is the owner's call and it is not done here.
- Commit _content_ policy — what a commit may contain, what must leave the tree — is order 069 and
  `docs/reports/069-snapshots-external.md`, not this note.
