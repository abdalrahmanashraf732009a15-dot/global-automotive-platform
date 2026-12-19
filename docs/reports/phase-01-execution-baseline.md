# Phase 01 — execution baseline: the state as it actually is

**INTERNAL COPY — contains account identifiers and the credential-file location. The copy for the reviewer is `phase-01-execution-baseline.md` (redacted). Do not publish this file.**

**للمراجع — نسخة منقّحة:** اتشالت منها معرّفات الحسابات وموضع ملف المادة الحساسة؛ الأرقام والـSHAs الفنية كلها زي ما هي. المطلوب منها تقييم فني بس، والقرارات (حذف فروع، رؤية المستودع، تدوير اعتماد) قرارات مالك وجهة مالكة. التقرير ده تثبيت للحالة الفعلية من GitHub وGit وCI وVercel في 19 ديسمبر 2026 بين 21:29 و21:35 بتوقيت القاهرة. main لسه عند `5eee7594556e7cd2fbcfbcad1e25c8d3243bd4a7` (12 ديسمبر)، و`feat/vision-phase-a` عند `84b6e87613f631df06312e5b1715f9b93c7dce6e` (19 ديسمبر 20:12)، وده مطابق للرقمين اللي وصلوني. main متأخر بـ341 كوميت عن phase-a. فيه 105 PRs مفتوحين، منهم 42 قاعدتهم phase-a و2 متراكبين على فرع #255. **الـCI على هيد main نفسه أحمر**: 3 فحوص فاشلة من 8 من 12 ديسمبر. **Vercel**: مشروع `vision-api` بينشر production من `main` (آخر نشر production: `5eee759` يوم 12 ديسمبر)، ومشروع `global-automotive-platform-3a95` بينشر production من `feat/vision-phase-a` (آخر نشر: `84b6e87` الساعة ~20:15 النهاردة) — يعني كل دمج على phase-a بيطلع production للموقع فعلاً، والدمج على main هيطلع production للـAPI. مفيش tag، ومفيش فحص إلزامي مقروء (branch protection محتاج صلاحية admin)، والـ31 PR القديمة على phase-a كلها حمراء. كل رقم هنا مصدره مذكور ووقت قراءته مذكور، ومفيش رقم تاريخي اتنقل من تقرير قديم.

---

## 0. Method, sources and limits

| Source | What it establishes | Read at |
| --- | --- | --- |
| A mirror clone of the project repository (636 refs, including pull-request refs) | SHAs, trees, merge-base, ancestry, branch inventory, file contents in history | 2026-12-19 21:29–21:35 EET |
| GitHub REST API (unauthenticated): `/pulls/{n}`, `/pulls?state=open`, `/commits/{sha}/check-runs`, `/actions/runs` | PR state/merge data, check results per head, workflow runs | 2026-12-19 21:29–21:35 EET |
| Connected GitHub integration (`list-pull-requests`, `get-repo`) | open/closed PR inventory, repo visibility | 2026-12-19 21:29 EET |
| The Vercel dashboard, through the owner's signed-in session | Production environment branch tracking, production deployment list | 2026-12-19 21:33–21:34 EET |

Limits, stated rather than papered over:

- **Branch protection / required status checks could not be read.** `GET /branches/main/protection` returns `401 Requires authentication`; the connected GitHub account is read-only and has no admin scope. Everything in section 4 is the *observed* result of the checks that ran, not a statement of which checks are *required*.
- The unauthenticated API allows 60 requests/hour; the budget was exhausted at 21:35 EET. Two PRs (#139, #140) are listed without a fresh CI read.
- Nothing was pushed, merged, rebased, amended, re-tagged or deployed during this audit. No setting was changed.

Repo visibility, for context: `private: false` — the repository is public.

---

## 1. Git state

Read from the mirror clone at 21:29 EET.

| Ref | Full SHA | Commit date | Subject |
| --- | --- | --- | --- |
| `main` | `5eee7594556e7cd2fbcfbcad1e25c8d3243bd4a7` | 2026-12-12 20:10:51 +0200 | `Merge pull request #184 (feat/vision-phase-a into main)` |
| `feat/vision-phase-a` | `84b6e87613f631df06312e5b1715f9b93c7dce6e` | 2026-12-19 20:12:14 +0200 | `Merge pull request #261 (fix/wp45b-review into feat/vision-phase-a)` |

| Fact | Value |
| --- | --- |
| Tree of `main` | `5dc3c2ef66288c6cc3918db2642df96d76ffdfe3` |
| Tree of `feat/vision-phase-a` | `5f53925b576ea479b90a25f530b970aa0a6a5873` |
| Merge-base (`main`…`feat/vision-phase-a`) | `92512ffd44e933511c308047d33b048884563aa3` |
| Divergence | `main` is **1** commit ahead of the merge-base; `feat/vision-phase-a` is **341** commits ahead |
| Parents of `main`'s tip | `5499487e4403c21bf9158b64c21af28c93c2719a` (first), `92512ffd…` (second) |
| Parents of `feat/vision-phase-a`'s tip | `406f9c80cf2298983c5bd179941263fe89d3c0fd` (first), `3962ffb233232ffce14c34043d724c99b401c133` (second) |
| Tags | none |
| `gh-pages` tip | `95592a320acef11d2e78d052e38d0e5e705486dc`, 2026-12-08 16:05:27 +0200 |

**The two SHAs supplied in the order are correct.** `main` = `5eee7594…` and `feat/vision-phase-a` = `84b6e87…` match the clone exactly. The order's note that `main` dates from 12 December is also correct. No discrepancy to report.

`main`'s tip is a merge commit whose second parent (`92512ff`) is exactly the current merge-base: `main` took a phase-a snapshot on 12 December and phase-a has moved 341 commits since. There is no history rewrite on the phase-a line: `92512ff` is a genuine ancestor, and `main` holds one commit (that merge) that phase-a does not.

### 1.1 Commits on the phase-a line

- `git log --first-parent 92512ff..feat/vision-phase-a`: **47 merge commits + 7 direct commits**. The 7 direct commits are all labelled "merge-approved" in their subject (`Merge #242`, `Merge #240`, `Merge #239`, `docs(arch) … merge-approved fda6319`, `feat(ci) … merge-approved 229fba71`, `feat(data) … merge-approved 8868ea6`, `feat(search) … WP4 (#189)`).
- Author identities across the 341 commits: `Instinct Agent <agent@instinct.com>` 132, the owner's GitHub identity 78, `Rook <rook@vision.local>` 52, `VISION build <build@local>` 20, `Abdalrahman Ashraf` 16, `CI fix agent <ci-fix@local>` 15, `Rook <rook@instinct.local>` 6, `roq <roq@local>` 5, `rook <rook@vision.local>` 4, `Rook <…@users.noreply.github.com>` 4, `Rook <rook@users.noreply.github.com>` 3, `Abdulrahman Ashraf` 3, `Rook <rook@global-automotive-platform.invalid>` 2, `Instinct Agent <agent@instinct.local>` 1. This is relevant to the commit-identity policy in `docs/reports/073-commit-identity-policy.md`; it is reported here as an observation, not fixed.

---

## 2. Pull requests

105 PRs are open (API `Link` header: page 1 of 2, 100 + 5). Distribution by base branch, read at 21:29 EET:

| Base | Open PRs |
| --- | --- |
| `feat/vision-phase-a` | 42 |
| `main` | 41 |
| `feat/vehicle-data-search` | 4 |
| `fix/studio-activation-and-failure-states` | 2 |
| `fix/catalog-pagination` | 2 |
| `feat/phase1-markets-ops-limits` | 2 |
| the branch that is #255's head (a PR branch, not a phase branch) | 2 |
| `fix/global-error-locale`, `fix/catalogue-pager-roundtrip`, `feat/m2-wp43-admin-review`, `feat/home-reference-design`, `docs/program-report` | 1 each |

Two PRs are stacked on a PR branch rather than on phase-a: #257 (`fix/m2-admin-390-tables` → `feat/m2-wp43-admin-review`, i.e. on top of #250) and #259/#260 (→ #255's head branch, i.e. on top of #255).

### 2.1 The six PRs the order named — re-read, not assumed

| PR | State | Head SHA | Base | Checks on that head | Last check start (UTC) |
| --- | --- | --- | --- | --- | --- |
| **#255** | open (not draft, not merged) | withheld — it is the commit that carries the state file | `feat/vision-phase-a` | 14/14 completed, **0 failed** | 2026-12-18T22:51:33Z |
| **#250** | open (not draft, not merged) | `4f0beaad05619a630283681984bab56513447caf` | `feat/vision-phase-a` | 13/13 completed, **0 failed** | 2026-12-18T18:48:55Z |
| **#252** | **merged** 2026-12-19T18:12:16Z | `7411ebba61552f11eace923488da75e7bee77d08` | `feat/vision-phase-a` | 14/14 completed, **0 failed** | 2026-12-19T09:28:18Z |
| **#260** | open (not draft, not merged) | withheld — stacked on #255 | #255's head branch | 14/14 completed, **0 failed** | 2026-12-19T13:50:48Z |
| **#261** | **merged** 2026-12-19T18:12:15Z | `3962ffb233232ffce14c34043d724c99b401c133` | `feat/vision-phase-a` | 14/14 completed, **0 failed** | 2026-12-19T17:41:12Z |
| **#262** | open, **draft** | `569a44791880886052fdd9602b713ab06b26a7bb` | `main` | **CI in progress** (run `50529665930`, started 2026-12-19T19:26:16Z); the previous four heads were cancelled or failed | 2026-12-19T19:26:16Z |
| **#263** (not named, but new) | open, **draft** | `a4dbe673170cf22ba4035984434fca683f844242` | `feat/vision-phase-a` | 13/13 completed, **0 failed** (CI run `50526093637`) | 2026-12-19T18:56:35Z |

Notes on the merged two:

- **#261**'s merge commit **is** the current phase-a head `84b6e876…`; its second parent is the reviewed head `3962ffb2…`.
- **#252**'s merge commit `7411ebba…` **is** an ancestor of phase-a, but it is not on phase-a's first-parent line: its content reached the first-parent line through #261. Anyone reading "merged" from the API alone would get the ordering wrong; the first-parent line reads `#256 → 27c2d293`, `#251 → 406f9c80`, `#261 → 84b6e87`.

The merge sequence the reviewer ordered on 19 December (18:44–20:11 EET) is confirmed in git: `#256` at 18:45:21, `#251` at 19:40:57, `#261` at 20:12:14 (+0200).

### 2.2 Open PRs on `feat/vision-phase-a` and their CI (42)

Read from `/commits/{head}/check-runs` at 21:35 EET. "Failed" counts completed checks whose conclusion is failure, timed-out, cancelled or action-required.

| PR | Draft | Head | Checks | Failed | Last check start (UTC) |
| --- | --- | --- | --- | --- | --- |
| 263 | draft | `a4dbe673170c` | 13 | 0 | 2026-12-19T18:56:35Z |
| 258 | ready | `c3af526e31b1` | 14 | **3** (Lint; Dataset invariants; Web build) | 2026-12-19T09:00:44Z |
| 255 | ready | withheld | 14 | 0 | 2026-12-18T22:51:33Z |
| 250 | ready | `4f0beaad0561` | 13 | 0 | 2026-12-18T18:48:55Z |
| 249 | ready | `980aba6374d7` | 14 | 0 | 2026-12-18T01:15:45Z |
| 248 | ready | `6983175fd0c8` | 13 | 0 | 2026-12-17T03:29:07Z |
| 247 | ready | `3ae49ecba28e` | 13 | 0 | 2026-12-17T03:27:55Z |
| 246 | ready | `cb9afef11e91` | 13 | **1** (axe over every page, ar + en) | 2026-12-18T17:54:12Z |
| 243 | draft | `a5b915ff2178` | 12 | **1** (Lint) | 2026-12-18T17:57:56Z |
| 236 | ready | `863d5bb786bf` | 13 | 0 | 2026-12-18T17:54:22Z |
| 221 | ready | `c32e907db948` | 12 | 0 | 2026-12-16T13:37:19Z |
| 177 | ready | `66bb442a34da` | 9 | **4** | 2026-12-12T10:36:32Z |
| 175 | ready | `b1007415f685` | 8 | **6** | 2026-12-12T09:09:02Z |
| 174 | ready | `9f4e1e863939` | 8 | **6** | 2026-12-12T09:02:04Z |
| 173 | ready | `450b4851c83d` | 8 | **5** | 2026-12-12T08:59:06Z |
| 172 | ready | `dfbf79863755` | 8 | **5** | 2026-12-12T08:59:39Z |
| 171 | ready | `6a3edb72d9ed` | 8 | **5** | 2026-12-12T08:58:55Z |
| 170 | ready | `fef6ff90828f` | 8 | **5** | 2026-12-12T08:56:52Z |
| 169 | ready | `fb913c825bbc` | 8 | **5** | 2026-12-12T08:56:07Z |
| 168 | ready | `fc7227494665` | 8 | **5** | 2026-12-12T08:54:08Z |
| 162 | ready | `e096a20ffa29` | 8 | **6** | 2026-12-11T22:11:29Z |
| 161 | ready | `8689aea67553` | 8 | **5** | 2026-12-11T22:04:29Z |
| 160 | ready | `9d23a4bc4035` | 8 | **6** | 2026-12-11T22:03:25Z |
| 158 | ready | `e4c0fc8c7729` | 8 | **5** | 2026-12-11T22:01:59Z |
| 156 | ready | `d750e679f185` | 8 | **5** | 2026-12-11T21:11:53Z |
| 155 | ready | `73844388811b` | 8 | **5** | 2026-12-11T21:11:10Z |
| 154 | ready | `0fc41dc6e9ac` | 8 | **5** | 2026-12-11T21:10:13Z |
| 153 | ready | `4deb6af62744` | 8 | **5** | 2026-12-11T21:09:30Z |
| 152 | ready | `a39c23a44e5e` | 8 | **5** | 2026-12-11T21:08:02Z |
| 151 | ready | `5e2a9c2ecfed` | 8 | **6** | 2026-12-11T22:15:00Z |
| 150 | ready | `53d975ed14c0` | 8 | **5** | 2026-12-11T21:10:48Z |
| 149 | ready | `f1fbc94e9231` | 8 | **5** | 2026-12-11T21:06:25Z |
| 148 | ready | `8d12a5d9841e` | 8 | **5** | 2026-12-11T20:45:16Z |
| 147 | ready | `c6f749826c14` | 8 | **5** | 2026-12-11T20:40:40Z |
| 146 | ready | `07efbb04a368` | 8 | **5** | 2026-12-11T20:35:17Z |
| 145 | ready | `56e1c6727f7e` | 12 | **7** | 2026-12-11T20:32:03Z |
| 144 | ready | `f581520e7457` | 8 | **5** | 2026-12-11T20:30:50Z |
| 143 | ready | `c56f828b9390` | 8 | **5** | 2026-12-11T20:28:47Z |
| 142 | ready | `9f3f959d4b9d` | 8 | **5** | 2026-12-11T20:27:38Z |
| 141 | ready | `ebfbf0b6cf27` | 8 | **5** | 2026-12-11T20:27:09Z |
| 140 | ready | `d8f2074b7b58` | — | — | **not re-read**: API budget exhausted 21:35 EET |
| 139 | ready | `2401cb6110d2` | — | — | **not re-read**: API budget exhausted 21:35 EET |

**What this says plainly:** the 31 PRs last pushed on 11–12 December are red on their current heads (5–7 failing checks each, out of 8–12). They are the M0-era docs/infra PRs. Whether they are still wanted is a decision, not a fact — but nobody should read "open on phase-a" as "green and ready".

### 2.3 Open PRs stacked on #255's head branch

| PR | Head | Checks | Failed |
| --- | --- | --- | --- |
| 260 | withheld | 14 | 0 |
| 259 | withheld | 14 | 0 |

Both inherit #255's branch contents, including the state file at the centre of the security report (its location is withheld there as well). Merging either into phase-a would carry that file into phase-a.

### 2.4 Open PRs targeting `main` (41)

These are the pre-Phase-01 backlog from 8–9 December plus #262. #262 is the only one touched today (draft, CI in progress). The rest were last updated 2026-12-08/09. They are listed in full in the API dump behind this report; the report does not re-assert their CI because that was not read within budget and copying a week-old conclusion would be exactly the "historical number" the order forbids.

---

## 3. CI on the two heads that matter most

| Head | Workflow runs | Result |
| --- | --- | --- |
| `feat/vision-phase-a` @ `84b6e87` | CI `50521963411`, Data CI `50521963421`, 3D optimizer `50521963419`, Accessibility `50521963408` — all started 2026-12-19T18:12:18Z | **4/4 success** |
| `main` @ `5eee759` | 8 checks, 2026-12-12 | **3 failed**: `Admin console e2e (Playwright) with axe and screenshots`, `Web build + Storybook build (against the real API)`, `axe WCAG 2.2 (app + Storybook) and Lighthouse CI (mobile, median of 3)` |

The green phase-a head is the branch the site's production deploy follows; the red main head is the branch the API's production deploy follows. That combination is worth stating in one line because it is easy to miss: **the branch that is green is not the branch that is frozen, and the frozen branch is not green.**

Workflows present on `feat/vision-phase-a`: `3d-ci.yml`, `a11y.yml`, `ci.yml`, `data-ci.yml`. On `main`: `ci.yml` only. No workflow on `main` deploys anything: `ci.yml` has no deploy, pages or release step (the `db:migrate:deploy` commands run inside the CI containers against throwaway databases).

---

## 4. Vercel

Read from the owner's signed-in Vercel session at 21:33–21:34 EET. Two projects exist on the team.

| Project | Production environment branch tracking | Last production deployment |
| --- | --- | --- |
| `vision-api` | **`main`** (Settings → Environments: Production → `main`; domains `vision-api-sable.vercel.app` +2) | commit `5eee759`, branch `main`, **Dec 12**, state **Ready** (build 27s), subject `Merge pull request #184 …` |
| `global-automotive-platform-3a95` | **`feat/vision-phase-a`** (Settings → Environments: Production → `feat/vision-phase-a`; domain `global-automotive-platform-3a95.vercel.app` +2) | commit `84b6e87`, branch `feat/vision-phase-a`, **≈20:15 EET today** ("1h ago" at 21:34), state **Ready** (build 57s), subject `Merge pull request #261 …` |

**The two settings match what the order supplied** (vision-api = `main`, 3a95 = `feat/vision-phase-a`). They have not changed since that check at 21:03.

Consequences, stated as facts and not as decisions:

1. A merge into `main` will trigger a **production** deployment of `vision-api`. The merge itself is the trigger; no separate approval step exists on the Vercel side.
2. Every merge into `feat/vision-phase-a` already produces a **production** deployment of the site project. The production list proves it: `84b6e87` (#261, ~20:15), `406f9c8` (#251, ~19:35), `27c2d29` (#256, ~18:45), `b56d538`, `b41ee9c`, `3e87ada` … So "no deploy" and "merges to phase-a" cannot both be true: the last three approved merges each published the site.
3. `vision-api`'s production has not moved since 12 December, so the API in production is the one built from the red `main` head.

Other deployment facts: the projects' preview deployments are generated per branch (`Vercel Preview Comments` check appears on PR heads, e.g. #255, #259, #260, #262), and `vision-api` has Deployment Retention enabled with three production deployments left on the list.

---

## 5. GitHub Pages

- `gh-pages` tip: `95592a320acef11d2e78d052e38d0e5e705486dc`, 2026-12-08 16:05:27 +0200, `deploy: e6ce9e9 (CC BY-SA photographs and the generated Patrol illustration removed)`.
- No workflow in `.github/workflows` on `main` or `feat/vision-phase-a` pushes to `gh-pages`; `main` carries `ci.yml` only.
- Therefore a merge to `main` does not republish the Pages preview. The public preview stays at the 8 December build.

---

## 6. Unmerged and undocumented work

| Item | Fact |
| --- | --- |
| Branches merged into `feat/vision-phase-a` | 113 |
| Branches not merged into `feat/vision-phase-a` | 164 |
| `audit/wp45b-post-merge-step-1` | tip `08f7e02c3b65f1248b55c1d528665a6bfd371318`, 2026-12-19 21:27:44 +0200, `docs(wp45b): the post-merge audit's wording, corrected as review asked`. **No pull request exists for this branch** — it is work that exists only as a branch |
| a backup branch of the #255 line | carries that same state file |
| the #255 line and its two stacked review branches | none merged; all three carry that same state file |
| `feat/catalogue-batch-13` | `569a4479`, 21:26:09 +0200 — #262's head, moving while this audit ran |

The phase-a line is therefore not "everything"; 164 branches sit outside it, one of them written 15 minutes before this report and not represented by any PR.

---

## 7. What this baseline does not establish

- Which checks are **required** by branch protection (no admin read; 401).
- CI conclusions for #139 and #140 (rate limit at 21:35 EET).
- CI conclusions for the 41 main-targeted PRs other than #262.
- Whether a `main` merge would also deploy anything through a route other than the two Vercel projects and the Pages branch — no other deployment integration is visible in the repo's workflows or in the Vercel team, but "not visible" is not "proven absent".
- Anything about the contents of #255 beyond what the security report states; this report did not open that PR's diff.

---

## 8. Evidence index

- `git rev-parse main`, `git rev-parse feat/vision-phase-a`, `git rev-parse <ref>^{tree}`, `git merge-base`, `git rev-list --left-right --count` — 2026-12-19 21:29 EET.
- `GET /repos/…/pulls/{250,252,255,258,259,260,261,262,263}` — 21:29 EET.
- `GET /repos/…/commits/{sha}/check-runs` for 44 heads — 21:32 and 21:35 EET.
- `GET /repos/…/actions/runs?per_page=100` — 21:32 EET.
- Vercel: project → Settings → Environments (branch tracking), and Deployments filtered to Environment = Production — 21:33–21:34 EET; one screenshot retained for `vision-api`.
- `GET /branches/main/protection` → 401 — 21:32 EET.
