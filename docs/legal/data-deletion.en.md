> **DRAFT — NOT LEGAL ADVICE.** Drafted 2026-12-14 from the code on branch `feat/m2-wp18-legal`
> (base `c85f092d`). It has not been reviewed by a lawyer and must not be published as it stands.
> Every `[[PLACEHOLDER]]` has to be filled by the owner first; the list is in [README.md](README.md).
> The Arabic version is [data-deletion.ar.md](data-deletion.ar.md).

# Data Deletion — VISION

Version: draft 0.1 · Date: 2026-12-14 · Controller: `[[OPERATOR_LEGAL_NAME]]`

## 1. The short version

There is **no public account on VISION today**, so there is nothing for a visitor to delete from an
account: the site has no registration, no profile and no saved favourites, builds or history. What
exists is internal staff accounts, the security records that go with them, and the published
catalogue and directory data.

**Self-service account deletion does not exist and is not available.** This page describes the route
that works today, what it can remove, what it cannot, and what has to be built before a real
self-service deletion can be offered.

## 2. Do you have data on the site?

- **A visitor:** no account and no stored profile. The only trace of a visit is the short-lived rate
  limit counter and the request and access log lines described in the
  [privacy policy](privacy-policy.en.md) §2, which are not tied to a name.
- **A staff or administrator account holder:** an account row (email, password hash, status, roles,
  locale, last sign-in), session rows, and audit entries for the actions taken.
- **A business listed in `/dealers` or `/workshops`:** the details the business publishes itself,
  with the page it came from. That is a listing correction or removal request, not an account
  deletion (see §7).

## 3. What can be deleted today, and by whom

| Data                                     | How it is removed today                                                                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| A staff session                          | The account holder signs out, or an administrator revokes the account's sessions from the admin area.                                       |
| A staff account                          | Only by the operator, on a written request from the account holder or on the account's own end. No route in the product deletes an account. |
| An uploaded image and its licence record | By an administrator, who can revoke the licence (`PATCH /media/:id/licence/revoke`); the asset row and the revocation stay recorded.        |
| A browser's cookies                      | Sign out, or delete the cookies in the browser; the site stores nothing else in the browser.                                                |
| A directory row (dealer or workshop)     | By the operator, on a request from the business; the row's source URL and check date go with it.                                            |

## 4. Self-service deletion: planned, not yet available

Deleting your own account from the site is **not possible today**. Three things are missing, and
none of them exists in the code:

1. a public account to delete (no registration route exists);
2. a deletion route (no `DELETE` route exists anywhere in the API);
3. a written rule for what deletion keeps, for how long, and why — which is this document's open
   question for the owner.

Until all three exist, this page does not promise a button that is not there.

## 5. How to ask for deletion today

Write to `[[CONTACT_EMAIL]]` and say what you want removed. A request about an internal account is
handled by the operator directly.

**Open gap, stated plainly:** the only contact route the product has today is the project's public
issue tracker (`/contact` links to it). A public issue is not a private channel and must not be used
to send a deletion request. A private contact address therefore has to exist before this document or
the terms are published, and it is the first item on the pre-publication list in
[README.md](README.md).

## 6. What happens after a request

1. We confirm we are talking to the right person: `[[OWNER_DECISION: identity check for an account holder]]`.
2. We delete what can be deleted: the account row, its sessions, and any profile attached to it.
3. We keep what we must, and we say so:
   - **audit entries** stay, because the audit trail is append-only by design and records who changed
     published data;
   - **log lines** stay until their retention period ends (`[[LOG_RETENTION]]`);
   - **licence records** for an image stay, because they are the evidence that an asset was used
     lawfully.
4. We tell you what was deleted and what was kept, within `[[OWNER_DECISION: response period]]`.

A deletion cannot be undone.

## 7. Business listings

A dealer or workshop that wants its row corrected or removed writes to `[[CONTACT_EMAIL]]`. We
remove the row and record why. A removal does not delete the source page it came from; it stops the
site from publishing the row.

## 8. Backups

`[[OWNER_DECISION: whether backups exist, their retention, and how a deletion reaches a backup]]`
A deletion that has to reach a backup takes until the backup's own retention expires; that period is
stated here once the owner sets it.

## 9. Children and someone acting for another person

A parent or guardian asking on behalf of a child, or a person asking on behalf of someone else,
follows §5 with evidence of authority. `[[OWNER_DECISION: what evidence is accepted]]`

## 10. Changes to this page

This page changes when the deletion route changes, and before a new deletion feature runs, not after.

## 11. Where each statement in this draft comes from

This section is not part of the published page.

| Claim                                                       | Evidence in this repository                                                                                                   |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| No registration, so no public account                       | `apps/api/src/auth/auth.controller.ts` (`login`, `refresh`, `logout` only)                                                    |
| No delete route anywhere in the API                         | No `@Delete(` in `apps/api/src`                                                                                               |
| No self-service profile or favourites                       | `apps/api/src/community/community.module.ts` only; no favourites route                                                        |
| Sessions can be revoked by an administrator                 | `apps/api/src/admin/admin-users.controller.ts` (`POST :id/sessions/revoke`)                                                   |
| Licence revocation exists, the record stays                 | `apps/api/src/media/media.controller.ts` (`PATCH :id/licence/revoke`)                                                         |
| Audit trail refuses update and delete                       | `packages/db/migrations/0010_schema_hardening.sql` (`verification_audit_append_only()`)                                       |
| Contact route is the public issue tracker                   | `apps/web/src/app/[locale]/contact/page.tsx`                                                                                  |
| Two session cookies and the language cookie (`NEXT_LOCALE`) | `apps/web/src/lib/server-auth.ts`; `apps/web/src/middleware.ts`; no `localStorage` or `sessionStorage` call in `apps/web/src` |
