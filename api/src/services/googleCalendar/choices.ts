import type { PoolClient } from "pg";
import { z } from "zod";
import type { CalendarChoices, CalendarItemCounts, CalendarState } from "../../contracts/calendar.js";
import pool from "../../db/pool.js";
import { AppError } from "../../utils/AppError.js";
import { parseBody } from "../../utils/validate.js";
import { runMutation } from "../mutationRunner.js";
import { getUserTimezone } from "../viewService.js";
import { createCalendar, GoogleError } from "./client.js";
import {
  getAccessToken,
  getCalendarState,
  needsReconnect,
  notConnected,
  publishCalendarState,
  requireSettings,
  type ConnectionRow,
} from "./connection.js";
import { hasOwnTimeZone } from "./mapping.js";
import { BELONGS_IN_GOOGLE } from "./queue.js";

const MAX_NAME_LENGTH = 100;
/** Items older than this when syncing starts are not sent. */
const HISTORY_DAYS = 30;

const TYPE_OF = { syncEvents: "event", syncTasks: "task", syncNotes: "note" } as const;
const CHOICES = Object.keys(TYPE_OF) as (keyof CalendarChoices)[];

const choicesSchema = z.object({ syncEvents: z.boolean(), syncTasks: z.boolean(), syncNotes: z.boolean() });
const startSchema = choicesSchema.extend({ calendarName: z.string().trim().min(1).max(MAX_NAME_LENGTH) });
const changeSchema = choicesSchema.partial();

const QUEUE_AGAIN = `ON CONFLICT (connection_id, task_id) DO UPDATE
  SET version = queued.version + 1, attempts = 0, next_attempt_at = NOW()`;

/** Queues the dated items of these types, to be sent or removed as the choices now say. */
async function queueItems(client: PoolClient, connectionId: string, choices: (keyof CalendarChoices)[]): Promise<void> {
  await client.query(
    `INSERT INTO google_calendar_queue AS queued (connection_id, task_id)
     SELECT connection.id, tasks.id
       FROM google_calendar_connections connection
       JOIN collections ON collections.user_id = connection.user_id
       JOIN tasks ON tasks.collection_id = collections.id
      WHERE connection.id = $1 AND tasks.type = ANY($2::text[]) AND tasks.due_date >= connection.sync_from
     ${QUEUE_AGAIN}`,
    [connectionId, choices.map((choice) => TYPE_OF[choice])],
  );
}

/** An item without a zone of its own follows the preference, so a new one moves its event. */
export async function queueForNewTimeZone(client: PoolClient, userId: string): Promise<void> {
  const { rows } = await client.query<{ connection_id: string; task_id: string; due_timezone: string | null }>(
    `SELECT connection.id AS connection_id, tasks.id AS task_id, tasks.due_timezone
       FROM google_calendar_connections connection
       JOIN collections ON collections.user_id = connection.user_id
       JOIN tasks ON tasks.collection_id = collections.id
      WHERE connection.user_id = $1 AND tasks.due_time IS NOT NULL AND ${BELONGS_IN_GOOGLE}`,
    [userId],
  );
  const affected = rows.filter(({ due_timezone: timeZone }) => !hasOwnTimeZone(timeZone));
  if (affected.length === 0) return;
  await client.query(
    `INSERT INTO google_calendar_queue AS queued (connection_id, task_id) SELECT $1, UNNEST($2::uuid[]) ${QUEUE_AGAIN}`,
    [affected[0].connection_id, affected.map(({ task_id: taskId }) => taskId)],
  );
}

export async function getItemCounts(userId: string): Promise<CalendarItemCounts> {
  requireSettings();
  const { rows } = await pool.query<CalendarItemCounts>(
    `SELECT COUNT(*) FILTER (WHERE tasks.type = 'event')::int AS "syncEvents",
            COUNT(*) FILTER (WHERE tasks.type = 'task')::int AS "syncTasks",
            COUNT(*) FILTER (WHERE tasks.type = 'note')::int AS "syncNotes"
       FROM google_calendar_connections connection
       LEFT JOIN collections ON collections.user_id = connection.user_id
       LEFT JOIN tasks ON tasks.collection_id = collections.id
                      AND tasks.due_date >= COALESCE(connection.sync_from, CURRENT_DATE - $2::int)
      WHERE connection.user_id = $1
      GROUP BY connection.id`,
    [userId, HISTORY_DAYS],
  );
  if (rows.length === 0) throw notConnected();
  return rows[0];
}

/** Two clicks, or a click during a slow reply, must not create two calendars. */
async function leaseToCreate(
  userId: string,
  status: "setup" | "calendar_missing",
): Promise<ConnectionRow & { calendar_name: string | null }> {
  const { rows } = await pool.query<ConnectionRow & { calendar_name: string | null }>(
    `UPDATE google_calendar_connections SET lease_until = NOW() + INTERVAL '1 minute'
      WHERE user_id = $1 AND status = $2 AND (lease_until IS NULL OR lease_until < NOW())
      RETURNING id, calendar_id, calendar_name, refresh_token_enc`,
    [userId, status],
  );
  if (rows.length > 0) return rows[0];

  const { connection } = await getCalendarState(userId);
  if (!connection) throw notConnected();
  if (connection.status === "needs_reconnect") throw needsReconnect();
  throw new AppError({ code: "CALENDAR_ALREADY_STARTED", message: "Syncing has already started", statusCode: 409 });
}

async function createLeasedCalendar(connection: ConnectionRow, name: string, timeZone: string): Promise<string> {
  try {
    return await createCalendar(await getAccessToken(connection), name, timeZone);
  } catch (err) {
    await pool.query("UPDATE google_calendar_connections SET lease_until = NULL WHERE id = $1", [connection.id]);
    if (!(err instanceof GoogleError)) throw err;
    console.error(`[google-calendar] creating the calendar failed: ${err.message}`);
    throw new AppError({
      code: "GOOGLE_UNAVAILABLE",
      message: "Google did not create the calendar. Try again in a moment",
      statusCode: 502,
    });
  }
}

export async function startSync(userId: string, body: unknown): Promise<CalendarState> {
  requireSettings();
  const { calendarName, ...choices } = parseBody(startSchema, body);
  const connection = await leaseToCreate(userId, "setup");
  const calendarId = await createLeasedCalendar(connection, calendarName, await getUserTimezone(userId));

  await runMutation(async ({ client }) => {
    const { rows } = await client.query(
      `UPDATE google_calendar_connections
          SET calendar_id = $2, calendar_name = $3, sync_events = $4, sync_tasks = $5, sync_notes = $6,
              sync_from = CURRENT_DATE - $7::int, status = 'active', lease_until = NULL
        WHERE id = $1
        RETURNING id`,
      [connection.id, calendarId, calendarName, choices.syncEvents, choices.syncTasks, choices.syncNotes, HISTORY_DAYS],
    );
    if (rows.length === 0) throw notConnected();
    await queueItems(client, connection.id, CHOICES.filter((choice) => choices[choice]));
  });
  return publishCalendarState(userId);
}

/** Replaces a calendar the user deleted in Google. Everything is sent again, to the new one. */
export async function recreateCalendar(userId: string): Promise<CalendarState> {
  requireSettings();
  const connection = await leaseToCreate(userId, "calendar_missing");
  const name = connection.calendar_name ?? "Planner";
  const calendarId = await createLeasedCalendar(connection, name, await getUserTimezone(userId));

  await runMutation(async ({ client }) => {
    const { rows } = await client.query<CalendarChoices>(
      `UPDATE google_calendar_connections
          SET calendar_id = $2, status = 'active', lease_until = NULL, retry_at = NULL, failures = 0
        WHERE id = $1
        RETURNING sync_events AS "syncEvents", sync_tasks AS "syncTasks", sync_notes AS "syncNotes"`,
      [connection.id, calendarId],
    );
    if (rows.length === 0) throw notConnected();
    await client.query("DELETE FROM google_calendar_links WHERE connection_id = $1", [connection.id]);
    await queueItems(client, connection.id, CHOICES.filter((choice) => rows[0][choice]));
  });
  return publishCalendarState(userId);
}

export async function updateChoices(userId: string, body: unknown): Promise<CalendarState> {
  requireSettings();
  const wanted = parseBody(changeSchema, body);

  await runMutation(async ({ client }) => {
    const { rows } = await client.query<CalendarChoices & { id: string }>(
      `SELECT id, sync_events AS "syncEvents", sync_tasks AS "syncTasks", sync_notes AS "syncNotes"
         FROM google_calendar_connections WHERE user_id = $1 FOR UPDATE`,
      [userId],
    );
    if (rows.length === 0) throw notConnected();
    const { id, ...current } = rows[0];
    const next = { ...current, ...wanted };
    await client.query(
      "UPDATE google_calendar_connections SET sync_events = $2, sync_tasks = $3, sync_notes = $4 WHERE id = $1",
      [id, next.syncEvents, next.syncTasks, next.syncNotes],
    );
    await queueItems(client, id, CHOICES.filter((choice) => next[choice] !== current[choice]));
  });
  return publishCalendarState(userId);
}

/** Ends every wait, for the connection and for its single items. */
export async function retryNow(userId: string): Promise<CalendarState> {
  requireSettings();
  await runMutation(async ({ client }) => {
    const { rows } = await client.query<{ id: string }>(
      "UPDATE google_calendar_connections SET failures = 0, retry_at = NULL WHERE user_id = $1 RETURNING id",
      [userId],
    );
    if (rows.length === 0) throw notConnected();
    await client.query(
      "UPDATE google_calendar_queue SET attempts = 0, next_attempt_at = NOW() WHERE connection_id = $1",
      [rows[0].id],
    );
  });
  return publishCalendarState(userId);
}
