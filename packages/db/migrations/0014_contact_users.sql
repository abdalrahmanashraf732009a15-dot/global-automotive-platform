-- Up Migration
-- ---------------------------------------------------------------------------
-- 0014 - contact messages and user accounts (M2 WP15).
--
-- Number: the register in docs/migrations-numbering.md reserves 0014 for WP15
-- ("contact_users"). Order 022 fixed that register; order 016 fixed the rule that
-- a migration arrives with a written plan in the pull request that carries it.
--
-- Two tables, both new and both empty when this applies:
--
--   contact_messages - what a visitor sends from /contact. That page is the
--     product's first real contact channel; until now it only pointed at the
--     project's issue tracker. A message is a row with a status, so "nobody has
--     read this yet" and "this is answered" are told apart by the database and
--     not by someone's memory of an inbox.
--
--   user_accounts - the account record for a person, identified by an email
--     address or by a phone number. `users` (0001) stays the login identity: it
--     requires an email address, it carries the password hash, the roles and every
--     foreign key in the schema. `user_accounts` carries no credential and no
--     role, so a row here cannot grant access to anything. The reason it exists is
--     the phone column: the launch markets sign up with a phone number, and
--     users.email is NOT NULL.
--
--     The two are deliberately not joined by a foreign key in this migration. No
--     product path turns an account into a login yet (registration is closed for
--     stage 1), and a column nothing reads would be exactly the invention this
--     order warns about. When registration opens, that link is its own migration
--     with its own plan.
--
-- Neither table asserts a fact about a vehicle, so neither carries source_id or
-- verification_status: order 012's sourcing rule covers catalogue values, and the
-- origin of a contact message is the person who submitted it, which is the row
-- itself.
--
-- Measured before writing this file, on the schema as it stands at 0012:
--   users.id is uuid; users.email is varchar(320) NOT NULL; the account_status
--   enum is ('pending','active','suspended','deleted') and is reused below rather
--   than declared a second time.
-- ---------------------------------------------------------------------------

CREATE TABLE contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  email varchar(320) NOT NULL,
  subject varchar(160),
  body text NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'new',
  created_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz,
  handled_by uuid REFERENCES users (id),
  CONSTRAINT contact_messages_name_not_blank CHECK (length(btrim(name)) > 0),
  CONSTRAINT contact_messages_email_lower CHECK (email = lower(email)),
  CONSTRAINT contact_messages_email_shape CHECK (email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  CONSTRAINT contact_messages_body_not_blank CHECK (length(btrim(body)) > 0),
  CONSTRAINT contact_messages_status_known CHECK (status IN ('new', 'in_progress', 'closed')),
  -- Handled is one fact, not two: a row that names who handled it also says when,
  -- and a row that says when also names who.
  CONSTRAINT contact_messages_handled_pair CHECK ((handled_at IS NULL) = (handled_by IS NULL)),
  -- Closed means someone closed it. A closed message with nobody against it is the
  -- state that loses messages quietly, so the database refuses it.
  CONSTRAINT contact_messages_closed_is_handled CHECK (status <> 'closed' OR handled_at IS NOT NULL)
);

COMMENT ON TABLE contact_messages IS
  'Messages submitted from /contact. One row per submission; status says whether anyone has picked it up.';
COMMENT ON COLUMN contact_messages.email IS
  'Lower-case, as the sender typed it otherwise. The reply address; not a key, because one person may write twice.';
COMMENT ON COLUMN contact_messages.status IS
  'new: nobody has opened it. in_progress: someone is answering. closed: answered or dropped, and handled_at says when.';
COMMENT ON COLUMN contact_messages.handled_by IS
  'The staff account that closed or picked up the message. NULL while it is new.';

-- The admin queue reads one status at a time, newest first.
CREATE INDEX idx_contact_messages_queue ON contact_messages (status, created_at DESC);

CREATE TABLE user_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email varchar(320),
  phone varchar(16),
  status account_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  -- An account with neither identifier cannot be reached and cannot be found again.
  CONSTRAINT user_accounts_identity_present CHECK (email IS NOT NULL OR phone IS NOT NULL),
  CONSTRAINT user_accounts_email_lower CHECK (email IS NULL OR email = lower(email)),
  CONSTRAINT user_accounts_email_shape CHECK (
    email IS NULL OR email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  -- E.164 as the order writes it: a plus, a non-zero country code, 8 to 15 digits.
  CONSTRAINT user_accounts_phone_e164 CHECK (phone IS NULL OR phone ~ '^\+[1-9][0-9]{7,14}$')
);

COMMENT ON TABLE user_accounts IS
  'A person''s account identity: an email address, a phone number, or both. Holds no credential and no role.';
COMMENT ON COLUMN user_accounts.phone IS
  'E.164 with the leading plus, e.g. +201117968765. The identifier the launch markets sign up with.';
COMMENT ON COLUMN user_accounts.status IS
  'The same account_status enum users.status uses, so the two cannot drift in meaning.';

-- Both identifiers are unique among the rows that have them, and a NULL does not
-- collide with another NULL. Partial indexes rather than a UNIQUE constraint,
-- because a row may legitimately carry only one of the two.
CREATE UNIQUE INDEX ux_user_accounts_email ON user_accounts (email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX ux_user_accounts_phone ON user_accounts (phone) WHERE phone IS NOT NULL;

-- Down Migration
-- Named drops in dependency order, no CASCADE: contact_messages carries the only
-- foreign key between these two and the schema (handled_by -> users), and CASCADE
-- would also take out whatever else came to depend on them.
DROP TABLE IF EXISTS contact_messages;
DROP TABLE IF EXISTS user_accounts;
