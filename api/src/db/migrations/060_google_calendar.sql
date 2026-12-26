-- One-way sync of dated items to a calendar Planner creates in the user's Google account.

CREATE TABLE google_calendar_connections (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id           UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  google_sub        VARCHAR(255) NOT NULL,
  google_email      VARCHAR(320) NOT NULL,
  -- AES-256-GCM, not a hash: Google needs the token back. See utils/tokenEncryption.ts.
  refresh_token_enc TEXT NOT NULL,
  scopes            TEXT[] NOT NULL,
  calendar_id       TEXT,
  calendar_name     VARCHAR(100),
  sync_events       BOOLEAN NOT NULL DEFAULT TRUE,
  sync_tasks        BOOLEAN NOT NULL DEFAULT TRUE,
  sync_notes        BOOLEAN NOT NULL DEFAULT FALSE,
  -- Items dated before this day are not sent.
  sync_from         DATE,
  status            VARCHAR(20) NOT NULL DEFAULT 'setup'
                    CHECK (status IN ('setup', 'active', 'needs_reconnect', 'calendar_missing')),
  last_synced_at    TIMESTAMPTZ,
  lease_until       TIMESTAMPTZ,
  retry_at          TIMESTAMPTZ,
  failures          INTEGER NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- What Google has. task_id has no foreign key: the row must outlive the task
-- until its event is deleted in Google.
CREATE TABLE google_calendar_links (
  connection_id   UUID NOT NULL REFERENCES google_calendar_connections(id) ON DELETE CASCADE,
  task_id         UUID NOT NULL,
  google_event_id VARCHAR(1024) NOT NULL,
  -- Google never frees the id of a deleted event, so a returning item gets a new one.
  generation      INTEGER NOT NULL DEFAULT 0,
  base            JSONB,
  last_error      TEXT,
  PRIMARY KEY (connection_id, task_id)
);
CREATE INDEX idx_google_calendar_links_task_id ON google_calendar_links(task_id);

-- Tasks to compare with Google. No foreign keys: a write to tasks, or the
-- deletion of an account, must never fail because of this table.
CREATE TABLE google_calendar_queue (
  connection_id   UUID NOT NULL,
  task_id         UUID NOT NULL,
  version         BIGINT NOT NULL DEFAULT 1,
  attempts        INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (connection_id, task_id)
);
CREATE INDEX idx_google_calendar_queue_task_id ON google_calendar_queue(task_id);

-- A trigger rather than service code: about 25 statements write to tasks, and
-- cascades delete more. Rows already queued count as targets because the event
-- may be on its way to Google before its link is saved.
CREATE FUNCTION queue_google_calendar_task() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  changed_id UUID := COALESCE(NEW.id, OLD.id);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM google_calendar_connections) THEN
    RETURN NULL;
  END IF;

  INSERT INTO google_calendar_queue AS queued (connection_id, task_id)
  SELECT connection.id, changed_id
    FROM collections
    JOIN google_calendar_connections connection ON connection.user_id = collections.user_id
   WHERE collections.id IN (OLD.collection_id, NEW.collection_id)
  UNION
  SELECT connection_id, changed_id FROM google_calendar_links WHERE task_id = changed_id
  UNION
  SELECT connection_id, changed_id FROM google_calendar_queue WHERE task_id = changed_id
  ON CONFLICT (connection_id, task_id) DO UPDATE
    SET version = queued.version + 1, attempts = 0, next_attempt_at = NOW();

  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_queue_google_calendar_task
  AFTER INSERT OR DELETE ON tasks
  FOR EACH ROW EXECUTE FUNCTION queue_google_calendar_task();

-- Only the fields Google receives, so that reordering or editing notes queues nothing.
CREATE TRIGGER trg_queue_google_calendar_task_change
  AFTER UPDATE ON tasks
  FOR EACH ROW
  WHEN ((OLD.collection_id, OLD.type, OLD.title, OLD.due_date, OLD.due_time, OLD.due_timezone,
         OLD.duration_minutes, OLD.recurrence_rule, OLD.is_completed)
    IS DISTINCT FROM
        (NEW.collection_id, NEW.type, NEW.title, NEW.due_date, NEW.due_time, NEW.due_timezone,
         NEW.duration_minutes, NEW.recurrence_rule, NEW.is_completed))
  EXECUTE FUNCTION queue_google_calendar_task();
