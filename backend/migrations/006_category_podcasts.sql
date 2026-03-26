ALTER TABLE podcasts ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_podcasts_user_category ON podcasts(user_id, category, created_at DESC);
