-- Extend the type CHECK constraint to include new category types and location
ALTER TABLE interests DROP CONSTRAINT IF EXISTS interests_type_check;
ALTER TABLE interests ADD CONSTRAINT interests_type_check CHECK (type IN (
  'person', 'company', 'trend', 'career', 'topic',
  'technology', 'business', 'politics', 'science', 'sports',
  'entertainment', 'health', 'finance', 'culture', 'location'
));
