-- Add image and audio support to articles, and interest_name to podcasts

ALTER TABLE articles ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE articles ADD COLUMN IF NOT EXISTS audio_url TEXT;

ALTER TABLE podcasts ADD COLUMN IF NOT EXISTS interest_name TEXT NOT NULL DEFAULT '';
