import type { PoolClient } from "pg";
import pool from "../../db/pool.js";
import type { RecurrenceRule } from "../../types/recurrence.js";
import { runMutation } from "../mutationRunner.js";
import type { ConnectionRow } from "./connection.js";
import type { CalendarItem, GoogleEvent } from "./mapping.js";

/** After this many refusals an item waits for an edit or for Retry. */
const MAX_ATTEMPTS = 8;

const LEASE = "INTERVAL '2 minutes'";

/** 1 minute, then twice as long each time, up to an hour. */
const nextTry = (failures: string) =>
  `NOW() + LEAST(INTERVAL '1 hour', INTERVAL '1 minute' * POWER(2, LEAST(${failures}, 6)))`;

/** True for a task that belongs in Google, given its collection. Never true before syncing starts. */
export const BELONGS_IN_GOOGLE = `COALESCE(
  collections.user_id = connection.user_id
  AND tasks.due_date >= connection.sync_from
  AND CASE tasks.type
        WHEN 'event' THEN connection.sync_events
        WHEN 'task' THEN connection.sync_tasks
        ELSE connection.sync_notes
      END, FALSE)`;

const CAN_SEND = `connection.status = 'active'
  AND (connection.lease_until IS NULL OR connection.lease_until < NOW())
  AND (connection.retry_at IS NULL OR connection.retry_at <= NOW())
  AND EXISTS (SELECT 1 FROM users WHERE users.id = connection.user_id AND users.disabled_at IS NULL)
  AND EXISTS (SELECT 1 FROM google_calendar_queue queue
               WHERE queue.connection_id = connection.id AND queue.next_attempt_at <= NOW())`;

/** The right to send for one connection. Whoever holds the current `until` holds the lease. */
export interface Lease extends ConnectionRow {
  user_id: string;
  calendar_id: string;
  until: string;
}

/** What Google has for a task. */
export interface Link {
  /** Null: nothing. */
  eventId: string | null;
  /** Part of the event id. Google never frees the id of a deleted event, so it only goes up. */
  generation: number;
  /** The event as last sent. Null with an `eventId`: its creation was never confirmed. */
  base: GoogleEvent | null;
}

export interface QueuedItem {
  connectionId: string;
  taskId: string;
  version: string;
  /** False once the task is deleted in Planner. */
  exists: boolean;
  /** The task, or null when Google should have nothing. */
  wanted: CalendarItem | null;
  userTimeZone: string;
  link: Link;
}

/** The queue has no foreign keys, so a change made during a disconnect can leave rows behind. */
export async function deleteOrphans(): Promise<void> {
  await pool.query(
    `DELETE FROM google_calendar_queue queue
      WHERE NOT EXISTS (SELECT 1 FROM google_calendar_connections WHERE id = queue.connection_id)`,
  );
}

export async function dueConnections(): Promise<string[]> {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT id FROM google_calendar_connections connection WHERE ${CAN_SEND} ORDER BY last_synced_at NULLS FIRST`,
  );
  return rows.map(({ id }) => id);
}

export async function takeLease(connectionId: string): Promise<Lease | null> {
  const { rows } = await pool.query<Lease>(
    `UPDATE google_calendar_connections connection SET lease_until = NOW() + ${LEASE}
      WHERE id = $1 AND ${CAN_SEND}
      RETURNING id, user_id, calendar_id, refresh_token_enc, lease_until::text AS until`,
    [connectionId],
  );
  return rows.at(0) ?? null;
}

/** False when the lease was lost, for example because the user disconnected. */
export async function renewLease(lease: Lease): Promise<boolean> {
  const { rows } = await pool.query<{ until: string }>(
    `UPDATE google_calendar_connections SET lease_until = NOW() + ${LEASE}
      WHERE id = $1 AND lease_until = $2::timestamptz AND status = 'active'
      RETURNING lease_until::text AS until`,
    [lease.id, lease.until],
  );
  if (rows.length === 0) return false;
  lease.until = rows[0].until;
  return true;
}

const ON_RELEASE = {
  synced: "lease_until = NULL, failures = 0, retry_at = NULL, last_synced_at = NOW()",
  stopped: "lease_until = NULL",
  unavailable: `lease_until = NULL, failures = failures + 1, retry_at = ${nextTry("failures")}`,
  calendar_missing: "lease_until = NULL, status = 'calendar_missing'",
};

export type Outcome = keyof typeof ON_RELEASE;

export async function releaseLease(lease: Lease, outcome: Outcome): Promise<void> {
  await pool.query(
    `UPDATE google_calendar_connections SET ${ON_RELEASE[outcome]} WHERE id = $1 AND lease_until = $2::timestamptz`,
    [lease.id, lease.until],
  );
}

interface QueuedItemRow {
  task_id: string;
  version: string;
  exists: boolean;
  is_wanted: boolean;
  title: string;
  due_date: string;
  due_time: string | null;
  due_timezone: string | null;
  duration_minutes: number | null;
  recurrence_rule: RecurrenceRule | null;
  is_completed: boolean;
  user_time_zone: string;
  google_event_id: string | null;
  generation: number;
  base: GoogleEvent | null;
}

export async function nextItem(connectionId: string): Promise<QueuedItem | null> {
  const { rows } = await pool.query<QueuedItemRow>(
    `SELECT queue.task_id, queue.version, tasks.id IS NOT NULL AS exists, ${BELONGS_IN_GOOGLE} AS is_wanted,
            tasks.title, tasks.due_date::text, LEFT(tasks.due_time::text, 5) AS due_time, tasks.due_timezone,
            tasks.duration_minutes, tasks.recurrence_rule, tasks.is_completed,
            COALESCE(preferences.time_zone, 'UTC') AS user_time_zone,
            link.google_event_id, COALESCE(link.generation, 0) AS generation, link.base
       FROM google_calendar_queue queue
       JOIN google_calendar_connections connection ON connection.id = queue.connection_id
       LEFT JOIN preferences ON preferences.user_id = connection.user_id
       LEFT JOIN google_calendar_links link ON link.connection_id = queue.connection_id AND link.task_id = queue.task_id
       LEFT JOIN tasks ON tasks.id = queue.task_id
       LEFT JOIN collections ON collections.id = tasks.collection_id
      WHERE queue.connection_id = $1 AND queue.next_attempt_at <= NOW()
      ORDER BY queue.next_attempt_at
      LIMIT 1`,
    [connectionId],
  );
  if (rows.length === 0) return null;
  const row = rows[0];
  return {
    connectionId,
    taskId: row.task_id,
    version: row.version,
    exists: row.exists,
    wanted: row.is_wanted
      ? {
          title: row.title,
          dueDate: row.due_date,
          dueTime: row.due_time,
          dueTimezone: row.due_timezone,
          durationMinutes: row.duration_minutes,
          recurrenceRule: row.recurrence_rule,
          isCompleted: row.is_completed,
        }
      : null,
    userTimeZone: row.user_time_zone,
    link: { eventId: row.google_event_id, generation: row.generation, base: row.base },
  };
}

export async function saveLink(item: QueuedItem, link: Link, db: PoolClient | typeof pool = pool): Promise<void> {
  await db.query(
    `INSERT INTO google_calendar_links (connection_id, task_id, google_event_id, generation, base)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (connection_id, task_id) DO UPDATE
       SET google_event_id = EXCLUDED.google_event_id, generation = EXCLUDED.generation,
           base = EXCLUDED.base, last_error = NULL`,
    [item.connectionId, item.taskId, link.eventId, link.generation, link.base],
  );
}

/** Records what Google now has. An item edited meanwhile has a new version and stays in the queue. */
export async function finishItem(item: QueuedItem, link: Link): Promise<void> {
  const key = [item.connectionId, item.taskId];
  await runMutation(async ({ client }) => {
    if (!item.exists) {
      await client.query("DELETE FROM google_calendar_links WHERE connection_id = $1 AND task_id = $2", key);
    } else if (link !== item.link) {
      await saveLink(item, link, client);
    }
    await client.query(
      "DELETE FROM google_calendar_queue WHERE connection_id = $1 AND task_id = $2 AND version = $3",
      [...key, item.version],
    );
  });
}

export async function postponeItem(item: QueuedItem, reason: string): Promise<void> {
  const key = [item.connectionId, item.taskId];
  await pool.query("UPDATE google_calendar_links SET last_error = $3 WHERE connection_id = $1 AND task_id = $2", [...key, reason]);
  await pool.query(
    `UPDATE google_calendar_queue
        SET attempts = attempts + 1,
            next_attempt_at = CASE WHEN attempts + 1 >= $4 THEN 'infinity' ELSE ${nextTry("attempts")} END
      WHERE connection_id = $1 AND task_id = $2 AND version = $3`,
    [...key, item.version, MAX_ATTEMPTS],
  );
}
