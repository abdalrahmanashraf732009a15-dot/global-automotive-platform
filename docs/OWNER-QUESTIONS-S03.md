## J5 - Moderation: no user-report/flag table in schema v1.3.1

What blocks: the moderation queue can only act on content that already exists
(community_posts, comments). There is no table for users to REPORT content
(no flags, no report counts, no reporter identity), so a "reported by users"
queue, reporter display, and report-based thresholds cannot be built without a
new migration.
Options: (a) add a reports/flags table in a later stage (needs a migration);
(b) keep moderator-driven review of all content only (current behaviour).
Recommendation: (a) when the owner wants community reporting; mechanics for
status transitions (published <-> hidden -> removed, reason required, audit
rows) are already in place and policy wording/thresholds stay with the owner.
Also: post/comment status is varchar(15) with no enum in the schema, so the
allowed transition set is defined in code (apps/api/src/admin/admin.dto.ts);
an enum would need a migration.
