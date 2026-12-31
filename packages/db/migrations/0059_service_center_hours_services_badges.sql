-- Up Migration
-- Service-centre hours/services/badges + reviewer uuid link.
ALTER TABLE service_centers
  ADD COLUMN IF NOT EXISTS opening_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS services text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS badges text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS reviewer_id uuid REFERENCES users(id) DEFERRABLE;
ALTER TABLE verification_audit
  ADD COLUMN IF NOT EXISTS reviewer_id uuid REFERENCES users(id) DEFERRABLE;
CREATE INDEX IF NOT EXISTS ix_service_centers_market_city ON service_centers (market_code, city);
CREATE INDEX IF NOT EXISTS ix_verification_audit_reviewer_id ON verification_audit (reviewer_id);
COMMENT ON COLUMN service_centers.opening_hours IS 'Opening hours by weekday; empty means unpublished, never invented.';
COMMENT ON COLUMN service_centers.services IS 'Services offered, from source evidence only.';
COMMENT ON COLUMN service_centers.badges IS 'Approved badges only; directory opens with approved rows.';
COMMENT ON COLUMN verification_audit.reviewer_id IS 'Reviewer user uuid link; reviewer text kept for legacy/system actors.';
