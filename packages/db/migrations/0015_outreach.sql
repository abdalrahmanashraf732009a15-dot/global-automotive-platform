-- Up Migration
-- ---------------------------------------------------------------------------
-- 0015 - companies and their outreach record (M2 WP17).
--
-- Number: the register in docs/migrations-numbering.md reserves 0015 for WP17
-- ("outreach"), and 0013, 0014, 0018 and 0019 are the files around it. 0017 is
-- reserved and unapproved, so this file takes the number the register gives it
-- rather than the next free one.
--
-- Two tables, both new and both empty when this applies:
--
--   companies - the ten companies the platform asks for rights, as rows instead
--     of a TypeScript file. Until now the record lived only in
--     scripts/company/company-registry.ts, so the admin console could not show a
--     company, filter by a right, or join a message to the company it went to.
--     `id` is the catalogue's own slug (`mercedes-benz`, not `mercedes`): the
--     same slug data/vehicles/<slug>/ and the WP7 candidate directories use, so a
--     row here joins to the data it is about.
--
--     The three rights stay three columns, because they are granted apart.
--     Mercedes-Benz is the case that proves it: on 2026-12-09 it refused its
--     images and its 3D models, and its descriptive data stayed. One column
--     cannot hold that, and a company's legal team would read one column as a
--     claim. The five values are the registry's five: pending, allowed, approved,
--     rejected, removed. `allowed` is not `approved` - descriptive facts carry no
--     licence to grant, so their use is an internal decision, not a permission.
--
--   company_outreach - one row per thing that happened in the conversation, and
--     one row per date the next word is due. A touch is a message that went or
--     came back; a follow-up is a date and a reason, with no channel and no
--     addressee, because nothing has been sent. Keeping them in one table is what
--     makes "contacted, and the next word is due on the 22nd" one read instead of
--     two, and the shape check below is what stops a follow-up from being read as
--     a message that went out.
--
-- Neither table asserts a fact about a vehicle, so neither carries source_id or
-- verification_status: order 012's sourcing rule covers catalogue values, and the
-- origin of a company row is the registry, which cites its own evidence per
-- company in scripts/company/company-registry.ts.
--
-- The tables are created empty on purpose. The rows come from
-- packages/db/seed/companies.json, which is generated from the registry and
-- docs/reports/contact-log.json and checked against both by
-- scripts/company/seed-data.test.ts: a migration that hard-coded ten companies
-- would be a second copy of the registry, free to drift from the first.
--
-- Measured before writing this file, on the schema as it stands at 0019:
--   users.id is uuid (0001), which is what recorded_by references; gen_random_uuid()
--   is already in use as a primary-key default (0014), so no extension is needed
--   here; no table named companies or company_outreach exists.
-- ---------------------------------------------------------------------------

CREATE TABLE companies (
  id text PRIMARY KEY,
  name_en varchar(120) NOT NULL,
  name_ar varchar(120) NOT NULL,
  country varchar(60) NOT NULL,
  website varchar(320) NOT NULL,
  data_rights varchar(12) NOT NULL DEFAULT 'pending',
  image_rights varchar(12) NOT NULL DEFAULT 'pending',
  model_3d_rights varchar(12) NOT NULL DEFAULT 'pending',
  outreach_status varchar(12) NOT NULL DEFAULT 'pending',
  notes text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- The catalogue slug shape: lower-case, digits and single hyphens. A row whose id
  -- cannot be a slug is a row nothing can join to.
  CONSTRAINT companies_id_slug CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT companies_name_en_not_blank CHECK (length(btrim(name_en)) > 0),
  CONSTRAINT companies_name_ar_not_blank CHECK (length(btrim(name_ar)) > 0),
  -- An http address here would be a downgrade the page links to, so only https.
  CONSTRAINT companies_website_https CHECK (website ~ '^https://[^[:space:]]+$'),
  CONSTRAINT companies_data_rights_known CHECK (
    data_rights IN ('pending', 'allowed', 'approved', 'rejected', 'removed')
  ),
  CONSTRAINT companies_image_rights_known CHECK (
    image_rights IN ('pending', 'allowed', 'approved', 'rejected', 'removed')
  ),
  CONSTRAINT companies_model_3d_rights_known CHECK (
    model_3d_rights IN ('pending', 'allowed', 'approved', 'rejected', 'removed')
  ),
  CONSTRAINT companies_outreach_status_known CHECK (
    outreach_status IN ('pending', 'contacted', 'rejected', 'approved', 'removed')
  ),
  -- Every company carries a line saying where the conversation stands. An empty
  -- string is a row that answers nothing while looking filled in.
  CONSTRAINT companies_notes_not_blank CHECK (length(btrim(notes)) > 0)
);

COMMENT ON TABLE companies IS
  'The companies the platform asks for rights, one row per company. Mirrors scripts/company/company-registry.ts; the registry is the source and scripts/company/seed-data.test.ts fails when the two disagree.';
COMMENT ON COLUMN companies.id IS
  'The catalogue slug, e.g. mercedes-benz. Not a uuid: it is the key the registry, the report matrix and the catalogue data already use.';
COMMENT ON COLUMN companies.data_rights IS
  'pending | allowed | approved | rejected | removed. allowed = descriptive facts, which carry no licence to grant; approved = the company granted it and RIGHTS_EVIDENCE cites the answer.';
COMMENT ON COLUMN companies.image_rights IS
  'The same five values, decided apart from the other two rights. Mercedes-Benz refused this one on 2026-12-09 and kept its data.';
COMMENT ON COLUMN companies.model_3d_rights IS
  'The same five values, decided apart from the other two rights.';
COMMENT ON COLUMN companies.outreach_status IS
  'pending | contacted | rejected | approved | removed. Where the conversation stands, which is not the same question as what each right is.';
COMMENT ON COLUMN companies.notes IS
  'The registry note for this company, verbatim: what happened, when, and who answered.';

CREATE TABLE company_outreach (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id text NOT NULL REFERENCES companies (id) ON DELETE RESTRICT,
  kind varchar(12) NOT NULL,
  -- A touch has a direction: 'outbound' is a message we sent, 'inbound' is one that
  -- came back. A follow-up has none, because nothing went.
  direction varchar(10),
  channel varchar(20),
  -- A touch carries the day it happened; a follow-up carries the day it is due.
  -- Two columns rather than one, so a reader cannot mistake a plan for a fact.
  occurred_on date,
  due_on date,
  contact varchar(320),
  subject varchar(200),
  notes text,
  reason text,
  recorded_by uuid REFERENCES users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT company_outreach_kind_known CHECK (kind IN ('touch', 'follow_up')),
  CONSTRAINT company_outreach_direction_known CHECK (
    direction IS NULL OR direction IN ('outbound', 'inbound')
  ),
  CONSTRAINT company_outreach_channel_known CHECK (
    channel IS NULL OR channel IN ('email', 'phone', 'contact-form', 'in-person', 'postal')
  ),
  -- A touch: the day it happened, which way it went, how, and to whom. A touch with
  -- no addressee is a conversation nobody can check.
  CONSTRAINT company_outreach_touch_shape CHECK (
    kind <> 'touch'
    OR (
      occurred_on IS NOT NULL
      AND due_on IS NULL
      AND direction IS NOT NULL
      AND channel IS NOT NULL
      AND contact IS NOT NULL
      AND length(btrim(contact)) > 0
    )
  ),
  -- A follow-up: the day it is due and why. It carries no channel, no direction and
  -- no addressee, because nothing has been sent - a follow-up that named an
  -- addressee would read as a message that went.
  CONSTRAINT company_outreach_follow_up_shape CHECK (
    kind <> 'follow_up'
    OR (
      due_on IS NOT NULL
      AND occurred_on IS NULL
      AND direction IS NULL
      AND channel IS NULL
      AND contact IS NULL
      AND subject IS NULL
      AND reason IS NOT NULL
      AND length(btrim(reason)) > 0
    )
  ),
  -- A touch cannot be dated after the day it was recorded: a planned message is not a
  -- message, and this is the schema's half of the rule scripts/company/outreach-tracker.ts
  -- enforces with `sent_on > today`.
  CONSTRAINT company_outreach_touch_not_after_recording CHECK (
    occurred_on IS NULL OR occurred_on <= created_at::date
  ),
  -- A follow-up is set for a day still to come.
  CONSTRAINT company_outreach_follow_up_not_past CHECK (
    due_on IS NULL OR due_on >= created_at::date
  )
);

COMMENT ON TABLE company_outreach IS
  'One row per touch (a message that went or came back) and one row per follow-up (a date and a reason). Created empty; the rows come from packages/db/seed/companies.json.';
COMMENT ON COLUMN company_outreach.kind IS
  'touch: it happened, on occurred_on. follow_up: it is due on due_on, with a reason and nothing sent.';
COMMENT ON COLUMN company_outreach.direction IS
  'outbound: we sent it. inbound: the company sent it. NULL on a follow-up.';
COMMENT ON COLUMN company_outreach.contact IS
  'The address, number or office the touch reached, as the record has it. NULL on a follow-up.';
COMMENT ON COLUMN company_outreach.reason IS
  'Why the next word is due on that day. NULL on a touch.';

-- The same message to the same address on the same day, the same way, is one row.
-- `lower(contact)` because an address is case-insensitive and 3D-Administration@bmw.de
-- and 3d-administration@bmw.de are the same mailbox.
CREATE UNIQUE INDEX ux_company_outreach_touch
  ON company_outreach (company_id, channel, direction, occurred_on, lower(contact))
  WHERE kind = 'touch';

-- One open follow-up per company. A second one would leave a reader guessing which
-- date is live, so scheduling again replaces the row rather than adding one.
CREATE UNIQUE INDEX ux_company_outreach_open_follow_up
  ON company_outreach (company_id)
  WHERE kind = 'follow_up';

-- The queue: every follow-up due on or before a day, soonest first.
CREATE INDEX idx_company_outreach_due ON company_outreach (due_on) WHERE kind = 'follow_up';

-- A company's conversation, newest first.
CREATE INDEX idx_company_outreach_company
  ON company_outreach (company_id, occurred_on DESC, created_at DESC);

-- Down Migration
-- Named drops in dependency order, no CASCADE: company_outreach carries the only
-- foreign key between the two, and CASCADE would also take out whatever else came to
-- depend on them.
DROP TABLE IF EXISTS company_outreach;
DROP TABLE IF EXISTS companies;
