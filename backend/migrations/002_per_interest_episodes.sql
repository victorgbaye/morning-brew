ALTER TABLE podcasts ADD COLUMN IF NOT EXISTS interest_id UUID REFERENCES interests(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_podcasts_user_interest ON podcasts(user_id, interest_id, created_at DESC);
