CREATE INDEX idx_activity_events_user_id_created_at_id ON activity_events (user_id, created_at DESC, id DESC);
