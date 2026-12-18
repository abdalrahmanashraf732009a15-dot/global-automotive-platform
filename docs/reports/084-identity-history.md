# Order 084 — the identity history, counted

**No commit from 18 Dec 2026 carries a sandbox or placeholder identity. The history before that
date still does, and it stays.** This note is the count behind that sentence, so a reviewer reading
the log does not have to guess whether what they see is a breach or a record.

## The placeholder identities still in the history

Measured on `feat/vision-phase-a` with `git log --format='%an <%ae>'`:

| Identity                                                 | Commits | What it is                                                 |
| -------------------------------------------------------- | ------- | ---------------------------------------------------------- |
| `sim <sim@local>`                                        | 104     | the earliest build identity, named after the machine       |
| `Rook <rook@vision.local>`                               | 49      | a working agent that signed its own commits                |
| `VISION build <build@local>`                             | 40      | a build identity, named after the job rather than a person |
| `VISION sprint <vision-sprint@users.noreply.github.com>` | 39      | a sprint identity with a GitHub noreply address            |

All of them predate 18 Dec 2026. None of them can be asked about a commit, which is the reason the
rule exists.

## Why they are not cleaned

Cleaning them means rewriting `feat/vision-phase-a`: every SHA after the first rewritten commit
changes. Rule 4 of the commit-identity policy forbids that, and the practical cost is larger than
the inconsistency — every merge approval names a SHA, and a rewrite voids all of them at once. The
history is also the record of how the branch was built; rewriting it to look tidier would remove the
evidence of the thing the policy is about.

## What is fixed, and from when

From 18 Dec 2026 the identity is `Instinct Agent <agent@instinct.com>`, and it holds: 280 commits on
`feat/vision-phase-a` carry it, the newest at 12:08 that day.

An older set carries `@instinct.local`, which is an **agent** identity, not a sandbox one: 34
commits on `feat/vision-phase-a` and 68 on `feat/m2-3d-catalogue-1000`. Those stay as they are, for
the same reason.

Seven commits written on the evening of 18 Dec carried `.local` after the fixed spelling was already
in the history. They were re-authored to `agent@instinct.com` on the three feature branches — `#255`,
`#250`, `#256` — and nothing on `main` or `feat/vision-phase-a`. Those heads moved, which voids any
approval that named the old SHAs.

## How to read the log

A reviewer checking "zero sandbox identity" should bound the check to commits from 18 Dec 2026. Over
the whole history the answer is no, and it cannot become yes without the rewrite the same policy
forbids — a rule that cannot be satisfied by any permitted action is a rule to state with its bound,
not to leave implied.
