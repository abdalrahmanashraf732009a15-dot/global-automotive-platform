# Commit attribution: the requester and the executor (META-007 §4)

خلاصة: اصطلاح تسمية الـcommitter باسم المراجع عند تنفيذ طلباته موثَّق هنا كما حصل فعلًا، ومعه
قاعدة مقترحة تفصل **الطالب** عن **المنفّذ**: الـauthor هو من كتب التغيير، والـcommitter هو من
نفّذ git، والطالب مكانه **في رسالة الكوميت** لا في حقل الهوية. لا إعادة كتابة تاريخ، ولا
force push، وأي تغيير هوية git مستقبلًا بأمر مكتوب فقط.

## What actually happened, and what it looks like

Commit `b975b54f5e690fcef5d8db2db595b87cd2231295` on `feat/vision-phase-a`, a revert of
`e9e76af9` (the parts read UI merge, #285), created 2026-12-22T13:22:41Z. Read from the
GitHub API, not from memory:

| field                              | value                                                  |
| ---------------------------------- | ------------------------------------------------------ |
| `commit.author`                    | `Instinct Agent <agent@instinct.com>`                  |
| `commit.committer`                 | `Instinct Review <review@instinct.local>`              |
| `author.login` / `committer.login` | `null` / `null` — neither identity is a GitHub account |
| `commit.verification`              | `verified: false`, `reason: "unsigned"`                |

The revert was executed by this side on the reviewer's rollback request, and the committer
name was set to the reviewer's label at execution time:

```
GIT_COMMITTER_NAME='Instinct Review' GIT_COMMITTER_EMAIL='review@instinct.local' git revert …
```

That is the convention as it was actually practised: **the committer field carried the name of
the party who asked**, so the record would show whose request the commit served. This document
records it; it does not endorse it.

## Why the practice is wrong

1. **git has no requester field, and the committer is not one.** The author/committer split
   exists for the case where one person applies another person's patch — the author wrote it,
   the committer applied it. Neither field means "who asked for this".
2. **It claims an act the named party did not perform.** The reviewer says he did not create
   the commit, and he is right: this side ran `git revert` and this side pushed. Writing his
   name as committer puts a false statement about his actions into a permanent, world-readable
   record — in a **public** repository.
3. **It destroys the one thing the field is good for.** When the committer field is used for
   attribution of requests, the record can no longer answer "who ran this" — the question a
   security or audit review actually asks.
4. **It is unrecoverable by design.** History is not rewritten here (see the rules below), so
   a wrong identity stays in the record. That is exactly why the identity has to be right
   before the commit, not after.

## The rule proposed from now on

| field       | who                                                                        |
| ----------- | -------------------------------------------------------------------------- |
| `author`    | the entity that **wrote** the change: the agent, or the human who wrote it |
| `committer` | the entity that **ran git and pushed**: always the executor                |
| requester   | a **trailer in the commit message**, never an identity field               |

```
fix(web): the parts proxy carries the version prefix

The proxy asked an unversioned path the API does not serve…

Requested-by: المراجع <reviewer@vision>
Order: META-007 F01
Reviewed-by: <whoever reviews, when a review happened>
Executed-by: Instinct Agent <agent@instinct.com>
```

- **Approved identities, and only these:** `Instinct Agent <agent@instinct.com>` for work this
  side executes; the owner's own account for commits he makes himself. No third party's name
  in `author` or `committer`, ever, whoever asked.
- **No invented addresses.** `review@instinct.local` is not a mailbox and never was; an
  identity string in a commit is a claim, and it should be one a person could answer.
- **No `Signed-off-by` for a party that did not sign.** A sign-off is a statement by the
  signer; a request is not a signature.
- **A request is recorded once, in the message,** with the order identifier that carries it, so
  the requester is as visible as the executor and cannot be confused with them.
- **Changing a git identity is a written order** — from the owner or the coordinator — and it
  is never retroactive.

## What is not allowed

- **No history rewrite.** `b975b54f` stays exactly as it is; nothing in this document changes
  it, and no `git commit --amend`, `filter-branch` or `filter-repo` is run on it.
- **No force push**, on any branch, for any reason connected to attribution.
- **No retroactive identity change.** A future commit may carry a better trailer; it may not
  re-label a past one.

## Blast radius: what this changes, what it affects, what a rollback needs

- **What changes:** one file, `docs/commit-attribution.md`, new on this branch. No code, no
  configuration, no schema, no dependency, no workflow.
- **What is affected at run time:** nothing. The document is read by people, not by the
  application: no import, no build step, no test and no deployment reads it. The commits the
  rule describes already exist and are not touched by it.
- **If it were deployed anyway:** a deployment would carry the file into the same public
  repository it already sits in. Nothing is served from it and nothing executes; the only
  effect is that the document becomes part of the built artefact's sources.
- **What a rollback would need:** a named executor with write access to `main` and the
  owner's approval, reverting this branch's commit. There is no migration, no stored state
  and no external system involved, so there is nothing to restore and no window in which
  anything can be lost. A rollback here is a revert of one document and nothing else.
- **What it does not authorize:** a merge, a deploy, a history rewrite, a force push, or a
  change to any existing commit's identity.

## How to check a commit's attribution

```
git show --no-patch --format='%H%n author:    %an <%ae> %ad%n committer: %cn <%ce> %cd%n%B' b975b54f
```

and, for the GitHub view (author/committer accounts and signature state):

```
GET https://api.github.com/repos/abdalrahmanashraf732009a15-dot/global-automotive-platform/commits/b975b54f5e690fcef5d8db2db595b87cd2231295
```

Both are read-only. The commits this branch's siblings created for META-007 §3 use
`Instinct Agent <agent@instinct.com>` as **both** author and committer, with the order id in
the message — the rule above, applied rather than described.
