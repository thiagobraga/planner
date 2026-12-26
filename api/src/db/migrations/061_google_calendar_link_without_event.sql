-- NULL: Google has no event for this task now. The link stays because its
-- generation says which event id may be used next.
ALTER TABLE google_calendar_links ALTER COLUMN google_event_id DROP NOT NULL;
