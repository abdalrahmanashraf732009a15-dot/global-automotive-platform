# Phase 01 — security review of the #255 incident

**للمراجع:** النسخة دي مطلوب منها **تقييم فني بس**. حذف الفروع، وتغيير رؤية المستودع، وتدوير الاعتماد عند الجهة المالكة — دي قرارات مالك وجهة مالكة، مش قرار مراجع. أي توصية هنا مكتوبة كاحتمال للمالك، مش كطلب منك.

**خلاصة عربية:** فيه **ملف حالة واحد في مسار مصادر الأصول** على خط #255 فيه **161 رابط تنزيل موقّع** من S3 بتاع Sketchfab (مفتاح وصول + توقيع + توكن جلسة مؤقت + وقت انتهاء). الملف **مش موجود** على الفرع الأساسي ولا على فرع المرحلة ولا على فرع النشر الثابت؛ موجود على **أربعة فروع وثلاثة PR refs** — والمستودع **عام**. **التقييم:** كل الـ161 رابط موقّع اتشاف كان **منتهي وقت الفحص**؛ ده وصف للروابط نفسها، ومش تأكيد من الجهة المالكة إن الاعتمادات الأساسية اتلغت. ومحاولتش أستخدم أي رابط ولا أي مفتاح. اللي فضل: إن المادة دي لسه قابلة للتنزيل من التاريخ. مفيش أي فحص أسرار في الـCI، ومفيش قاعدة تمنع الملف، والخطوة اللي بتكتب الروابط مش موجودة في المستودع. التقرير مافيهوش أي قيمة حساسة ولا مسار ولا اسم فرع ولا SHA.

---

## 1. What the problem is

A tracked JSON state file from the 3D-sourcing pipeline carries **pre-signed cloud storage download URLs**, including a temporary session credential, into a **public** git repository.

- Location: one state file in the asset-sourcing directory of the repository (path withheld here on purpose).
- Size at the head that carries it: about 3.6 MiB.
- Shape, without values: a per-model record; each record has a size map whose entries hold one download URL.
- Of 6,241 URLs in the file, **161 are signed storage URLs** on the model provider's bucket, carrying an access-key ID, an expiry, a signature and a temporary session token.
- The remaining 6,080 URLs are ordinary public model pages, not credentials.

Impact class: **exposure of temporary cloud credentials and signed download links in a public repository.** Not a password, not a long-lived API key, but real credential material while it was valid.

## 2. Where it is, and where it is not

Checked over every ref in a mirror clone of the repository (636 refs) on 19 December 2026, between 21:30 and 21:34 local time.

| Location | Carries the file |
| --- | --- |
| The #255 head branch | **yes** |
| Two review branches stacked on #255 (the heads of #259 and #260) | **yes** |
| One backup branch of the #255 line | **yes** |
| The pull-request references for #255, #259 and #260 (head and merge refs) | **yes** |
| The default branch | no |
| The phase integration branch | no |
| The static-preview branch | no |
| Every other ref (626 of 636) | no |

Repository visibility: **public**. The four branches are therefore readable, and the stored blobs downloadable, by anyone.

**No other file** in those branches carries signed-URL material. A targeted search for the marker set (signed-URL query parameters, cloud access-key shapes, private-key blocks) across the four affected branches, the default branch and the integration branch returns that one state file only. Three files matched a broader pattern and are **not** findings:

- a unit test that asserts a URL scrubber drops a query string;
- a storage-upload script that builds a signed header from environment variables at run time and stores no credential;
- a scraped page record containing a CDN image URL with query parameters.

## 3. How much material is in history

- Commits that touch the path, across all refs: **108**.
- Signed-URL occurrences summed over those 108 versions: **17,116**.
- The URLs were never refreshed: every version carries the same expiry window, so later versions add rows, not new credentials.

## 4. Are the credentials usable? — assessed, not tested

**No URL, key, signature or token was opened, requested, replayed or otherwise exercised.** The assessment comes from the material itself.

- **All 161 signed links observed were already expired at the time of the check.** Each carries an explicit expiry, and the latest expiry found anywhere in the 108 versions had passed roughly two and a half days before the check ran.
- That is an observation about the links, **not** confirmation from the issuing party that the underlying credentials were revoked or rotated. An expired link is strong evidence a session cannot be used; it is not the issuer's statement.
- **The public exposure window is not verified.** The links were already expired when the check ran, and the commit timestamps suggest a short window on the same day the file first entered the repository — but that is an estimate built from commit dates and the links' own expiry, not from an access log. No access log was available, so the timing is unverified.
- A temporary session token cannot be revived once expired, and an access-key identifier alone, without a valid signature and session token, is not usable.

**Conclusion, stated precisely:** every one of the 161 signed links observed was expired at the time of the check. There is no confirmation from the issuing party, and no rotation has taken place. What that does and does not establish is set out in section 8. The material remains downloadable from history, so this stays a finding, not a non-event.

The issuing party is the model provider (**Sketchfab**), whose bucket and download endpoint produced the URLs. Any invalidation or rotation is theirs to confirm. **No rotation or revocation has been performed, and this report does not claim one.**

## 5. Root cause

1. The sourcing pipeline calls the provider's download-info endpoint and receives a pre-signed storage URL for the model archive.
2. That URL is written into the state file, and the state file is tracked by git.
3. Nothing excludes the file: the ignore rules cover dependencies, environment files, build output and one other run-record directory — **not** the asset-sourcing directory.
4. No workflow scans committed content for secrets, so the commit passed every gate.

One fact worth recording because it bears on the fix: the script that writes the size map is **not in the branch tree**. The tree contains only consumers (one script that reconciles the state against the published catalogue and prints counts, and a downloader that fetches the URL without storing it). So the step that persisted provider URLs into the tracked file is an **undocumented local step** — which is also why it recurs across 108 commits.

## 6. Logs, artifacts and CI output

- **No workflow prints the file.** The four workflows upload API coverage, accessibility evidence, Lighthouse evidence, browser test results, a studio activation record and model-optimiser outputs. **None** uploads the asset-sourcing directory.
- The one script that reads the state file prints counts and model identifiers only; it does not print URLs.
- **No secret scanning exists in CI.** No gitleaks, trufflehog, detect-secrets or equivalent in any of the four workflows, and no dependency-audit step that looks at committed content.
- **Scope note:** the four workflows and the artifact paths listed above are what this review actually checked. No secret scanning exists in them. Anything outside that scope is not established by this review.

## 7. Recommended actions

Ordered by what closes the risk fastest. Items 3 and 4 are owner decisions; items 1, 2 and 6 are engineering.

1. **Do not merge #255, #259 or #260.** #259 and #260 are stacked on #255's branch and carry the same file; merging either into the integration branch would move it onto the phase line. (Consistent with the reviewer's standing hold on #255.)
2. **Delete the file on the branch line before any of that work is merged**, in one commit that also adds the ignore rules — so the branch stops carrying it forward even though history keeps the old blobs.
3. **Owner decision — branch deletion.** With history rewrite forbidden by the governing order, deleting the branches is **one containment option among several** — alongside caches, pull-request references, and any existing clone or fork — and it **reduces** access rather than guaranteeing removal: the host keeps unreachable objects for a period, pull-request references and caches can survive independently, and every existing clone or fork keeps its own copy. A branch deletion must not be described as "the material is gone".
4. **Owner decision — repository visibility.** The repository is public by the owner's standing decision. That decision is the owner's; the fact to weigh is that public plus this history means the blobs stay readable.
5. **Owner action — ask the provider to confirm** that the session behind the exposed access-key identifier is invalid (the links expired on 17 December) and to review how its download endpoint issues credentials. Record their answer; do not describe the ask as a completed rotation.
6. **Add the guard rails** in the attached patch: a secret-scan workflow that fails a pull request introducing signed URLs, cloud keys, private keys or provider tokens; ignore rules for the sourcing state file and its siblings; and a rule that the state file stores a model identifier, not a URL.

## 8. Residual risk and what remains open

| Item | Status |
| --- | --- |
| Live credential in the repository right now | **No evidence of one** — all 161 signed links observed were expired at the time of the check; no confirmation from the issuing party |
| Credential material still downloadable from history | **Yes** — 108 commits, 17,116 signed-URL occurrences, four branches and three pull-request references, in a public repository |
| Recurrence prevented by tooling | **Not yet** — patch supplied, not applied (no push available to this task) |
| Rotation or revocation by the issuing party | **Not performed, not claimed** |
| Whether a preview build from the #255 branch ever served the file over HTTP | **Unverified** — the file is not in a public static directory and no workflow publishes it, so nothing found suggests it was served; whether any preview build ever served it is not established. |
| Whether the same provider URLs appear in any CI artifact | **No evidence within the artifact paths checked** — none of them includes the sourcing directory |

## 9. How each conclusion was reached

- Ref inventory: every ref in a mirror clone was asked, one by one, whether the path exists in its tree; 10 of 636 answered yes.
- History size: the commits that touch the path were listed across all refs, and each version was parsed for signed-URL markers, counting occurrences without printing any value.
- Expiry: every signed URL's expiry parameter was read from the data and the maximum across all versions was taken.
- Absence elsewhere: a targeted marker search across the four affected branches, the default branch and the integration branch.
- CI: the four workflow files were read for artifact paths and for any secret-scanning step.
- Visibility: read from the repository's own metadata.
