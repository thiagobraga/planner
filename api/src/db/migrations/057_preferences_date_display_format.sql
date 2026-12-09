ALTER TABLE preferences
  ADD COLUMN date_display_format TEXT NOT NULL DEFAULT 'numeric'
  CHECK (date_display_format IN ('numeric', 'text'));
