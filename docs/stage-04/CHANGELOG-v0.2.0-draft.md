# Changelog entry draft for v0.2.0

> **خلاصة عربية:** مسودة بند تغييرات الإصدار v0.2.0 بترتيب الدمج، لم تُعتمد ولم يُنشأ لها tag، ولا تغيّر CHANGELOG الرئيسي.

Status: DRAFT. NOT APPROVED. No tag exists. The main `CHANGELOG.md` is not changed by this
file. The existing `CHANGELOG.md` section `0.2.0 (unreleased, 2026-12-03)` covers Stage 02;
at tag time that heading is replaced by the one below and its content is kept under
`Stage 02`.

## 0.2.0 (date of tag)

### Merged pull requests, in merge order

Heads are the second parent of each merge commit. Every run is attempt 1, all jobs success,
on that exact head. Job counts per run: UNVERIFIED.

| #   | PR                                                                            | Head merged                                | CI run                                                                                                               | Merge commit                               |
| --- | ----------------------------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | #13 Stage 02.1 fix round (P1-P8), consolidated                                | `37814498a3b6e54c1e64250a0b94d2482e4755a4` | [47179551243](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47179551243) | `b6ac8a7fe1ad5041bdb3bcee312e789399f3e474` |
| 2   | #14 self-hosted fonts and CI quality gates                                    | `02ea85b1066c292f2de77502396e30e88f8616aa` | [47322204585](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47322204585) | `5e519bada4b20f71e9caf32dfef68d0bbd472757` |
| 3   | #15 redis-backed rate limit and proxy settings                                | `4955860558436d8c972f851f5ffc0d76e34ec9aa` | [47323722024](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47323722024) | `1401140a81506e6f28e4541a5ab633a5f8c28291` |
| 4   | #16 generated database types from the migrated schema                         | `50430b842fd5b77e388a96cfd466a161034090da` | [47328548369](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47328548369) | `809c4c1bc98b1f7efc10285c9bd984db5e62bcb3` |
| 5   | #17 media upload path with licence evidence                                   | `da0533ac1349e863d1b53263a55fb7a40fab9c56` | [47330126433](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47330126433) | `1078522c92c01c604aae7dc2974f6769f3c62dfe` |
| 6   | #18 admin console with users and moderation sections                          | `92f95ce10cb09ef8c70dea8432783eee0704c678` | [47331617841](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47331617841) | `94f16f9b1bd1c0c55c68359f9e809e78c0687123` |
| 7   | #19 3d viewer hardening and measurement harness                               | `66bbc7bf7be8e04586a5ce6ea819f2fb56367df7` | [47332222355](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47332222355) | `27fd15d2a845c85e28e2285de8248647ced9b635` |
| 8   | #20 assurance: contract, security, e2e, perf baselines, runbooks, ROOK report | `9f04b5078f25947fc69c2e5c626166a488cedd46` | [47333045455](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47333045455) | `e1777ddb8906957bd7569b575bb2028144e85562` |

All eight were rebased before merge. The old pre-rebase heads and runs do not count.

### #21 and #22

- #21 RTL alignment fix for Latin car headings and stage badge wording: rebased onto main,
  old head `731b1e692e9db1be01da6c8f4911673561beec44`, new head
  `8a85aec7881acff8c8ad7bd32969243a16b6b935`, run
  [47334795274](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/47334795274)
  green. Merged as merge commit `4966507d5f807e4d5dbb2c317e5cbbf8577de755`.
- #22 K1 merge plan and record (docs only). To be recorded at merge.

### Stage 03 content (from the PR titles)

- Self-hosted fonts and CI quality gates (#14).
- Redis-backed rate limit and proxy settings (#15).
- Generated database types (#16).
- Media upload path with licence evidence (#17).
- Admin console with users and moderation sections (#18).
- 3D viewer hardening and measurement harness (#19).
- Assurance: contract, security, e2e, perf baselines, runbooks (#20).

### Stage 02 (unchanged from the existing section)

- Stage 02 and the 02.1 fix round, consolidated in #13.

### Known risks

- Lighthouse `/ar` performance is flaky. Run 47187301252 failed with a median of 0.890
  against a 0.9 threshold. Cause: UNVERIFIED.
- `apps/web/tsconfig.tsbuildinfo` is a tracked generated file. Rebase conflicts in it were
  resolved by taking main's version, with the owner's approval for that one file only.
- The database types drift check is PROVEN to fail on a hand edit: draft PR #23 (closed,
  never merged), run 47334708675, failing step
  `Run git diff --exit-code packages/db/src/generated/db-types.ts`.

### Not in this release

Marketplace, community, payments, parts catalogue. The dataset branch
(`data/s04-canonical-dataset`) is not merged and is not wired into the site. Stage status
stays NOT APPROVED until the owner accepts it.
