import type { PoolClient } from "pg";
import { GOOGLE_CLIENT, GOOGLE_TOKEN_KEY } from "../../config.js";
import type {
  CalendarConnectionStatus,
  CalendarDisconnectResult,
  CalendarFailedItem,
  CalendarState,
} from "../../contracts/calendar.js";
import pool from "../../db/pool.js";
import { AppError } from "../../utils/AppError.js";
import { canDecrypt, decryptToken } from "../../utils/tokenEncryption.js";
import { runMutation } from "../mutationRunner.js";
import { buildEvent, publishEvent } from "../syncService.js";
import { deleteCalendar, GoogleError, refreshAccessToken, revokeToken, type GoogleClient } from "./client.js";
import { BELONGS_IN_GOOGLE } from "./queue.js";

export interface ConnectionRow {
  id: string;
  calendar_id: string | null;
  refresh_token_enc: string;
}

interface ConnectionStateRow extends ConnectionRow {
  status: CalendarConnectionStatus;
  google_email: string;
  calendar_name: string | null;
  sync_events: boolean;
  sync_tasks: boolean;
  sync_notes: boolean;
  last_synced_at: Date | null;
  waiting: number;
  failed_count: number;
  failed_items: CalendarFailedItem[];
}

const MAX_FAILED_ITEMS = 20;

const settings = GOOGLE_CLIENT && GOOGLE_TOKEN_KEY ? { client: GOOGLE_CLIENT, key: GOOGLE_TOKEN_KEY } : null;

export const isAvailable = () => settings !== null;

export function requireSettings(): { client: GoogleClient; key: Buffer } {
  if (settings) return settings;
  throw new AppError({
    code: "CALENDAR_NOT_CONFIGURED",
    message: "Google Calendar sync is not set up on this server",
    statusCode: 503,
  });
}

export function notConnected(): AppError {
  return new AppError({ code: "NOT_FOUND", message: "No Google account is connected", statusCode: 404 });
}

export function needsReconnect(): AppError {
  return new AppError({
    code: "CALENDAR_NEEDS_RECONNECT",
    message: "Google no longer accepts this connection. Connect the same account again",
    statusCode: 409,
  });
}

/**
 * The trigger queues every change, also to items Google never has, so only the
 * rows that lead to a call count. A task that is no longer the user's shows the
 * title Google has.
 */
const CONNECTION_STATE = `
  SELECT connection.*, pending.waiting, pending.failed_count, pending.failed_items
    FROM google_calendar_connections connection
    CROSS JOIN LATERAL (
      SELECT COUNT(*) FILTER (WHERE NOT failed)::int AS waiting,
             COUNT(*) FILTER (WHERE failed)::int AS failed_count,
             COALESCE((jsonb_agg(jsonb_build_object('taskId', task_id, 'title', title) ORDER BY title, task_id)
                         FILTER (WHERE failed)), '[]') AS failed_items
        FROM (
          SELECT queue.task_id, queue.attempts > 0 AS failed,
                 COALESCE(CASE WHEN collections.user_id = connection.user_id THEN tasks.title END,
                          link.base ->> 'summary', '') AS title
            FROM google_calendar_queue queue
            LEFT JOIN google_calendar_links link
              ON link.connection_id = queue.connection_id AND link.task_id = queue.task_id
            LEFT JOIN tasks ON tasks.id = queue.task_id
            LEFT JOIN collections ON collections.id = tasks.collection_id
           WHERE queue.connection_id = connection.id
             AND (link.google_event_id IS NOT NULL OR ${BELONGS_IN_GOOGLE})
        ) item
    ) pending
   WHERE connection.user_id = $1`;

export async function getCalendarState(userId: string): Promise<CalendarState> {
  if (!settings) return { available: false, connection: null };
  const { rows } = await pool.query<ConnectionStateRow>(CONNECTION_STATE, [userId]);
  if (rows.length === 0) return { available: true, connection: null };
  const row = rows[0];
  return {
    available: true,
    connection: {
      // The stored status stays as it is: the row works again if the key returns.
      status: canDecrypt(settings.key, row.refresh_token_enc) ? row.status : "needs_reconnect",
      googleEmail: row.google_email,
      calendarName: row.calendar_name,
      syncEvents: row.sync_events,
      syncTasks: row.sync_tasks,
      syncNotes: row.sync_notes,
      lastSyncedAt: row.last_synced_at?.toISOString() ?? null,
      waiting: row.waiting,
      failedCount: row.failed_count,
      failedItems: row.failed_items.slice(0, MAX_FAILED_ITEMS),
    },
  };
}

/** Reads the state after a change and sends it to the user's open tabs. */
export async function publishCalendarState(userId: string): Promise<CalendarState> {
  const state = await getCalendarState(userId);
  publishEvent(buildEvent({
    entityType: "calendar_connection", eventType: "updated", entityId: userId, userId, payload: state,
  })).catch((err: unknown) => console.error("[sync] publish failed", err));
  return state;
}

function readToken(connection: Pick<ConnectionRow, "id" | "refresh_token_enc">): string | null {
  if (!settings) return null;
  try {
    return decryptToken(settings.key, connection.refresh_token_enc, connection.id);
  } catch (err) {
    console.error(`[google-calendar] cannot read the token of connection ${connection.id}: ${(err as Error).message}`);
    return null;
  }
}

/** Access tokens live an hour and are never stored. */
export async function getAccessToken(connection: ConnectionRow): Promise<string> {
  const { client } = requireSettings();
  const refreshToken = readToken(connection);
  if (!refreshToken) throw needsReconnect();
  try {
    return await refreshAccessToken(client, refreshToken);
  } catch (err) {
    if (!(err instanceof GoogleError) || err.reason !== "invalid_grant") throw err;
    // Matches the token too, so that a reconnect finished meanwhile is not undone.
    await pool.query(
      "UPDATE google_calendar_connections SET status = 'needs_reconnect' WHERE id = $1 AND refresh_token_enc = $2",
      [connection.id, connection.refresh_token_enc],
    );
    throw needsReconnect();
  }
}

/**
 * Deletes the connection with everything that hangs on it. Callers pass the
 * returned row to revokeStoredToken once their transaction has committed.
 */
export async function removeConnection(
  client: PoolClient,
  userId: string,
  { onlyIfEmailDiffers = false } = {},
): Promise<ConnectionRow | null> {
  const { rows } = await client.query<ConnectionRow>(
    `DELETE FROM google_calendar_connections
      WHERE user_id = $1
        AND (NOT $2::boolean OR LOWER(google_email) <> (SELECT LOWER(email) FROM users WHERE id = $1))
      RETURNING id, calendar_id, refresh_token_enc`,
    [userId, onlyIfEmailDiffers],
  );
  if (rows.length === 0) return null;
  await client.query("DELETE FROM google_calendar_queue WHERE connection_id = $1", [rows[0].id]);
  return rows[0];
}

/** Never throws: Planner has already let go of the connection. False when Google may still list Planner. */
export async function revokeStoredToken(connection: ConnectionRow): Promise<boolean> {
  const token = readToken(connection);
  if (!token) return false;
  try {
    await revokeToken(token);
    return true;
  } catch (err) {
    console.error(`[google-calendar] revoke failed: ${(err as Error).message}`);
    return false;
  }
}

async function tryDeleteCalendar(connection: ConnectionRow): Promise<boolean> {
  if (!connection.calendar_id) return false;
  try {
    await deleteCalendar(await getAccessToken(connection), connection.calendar_id);
    return true;
  } catch (err) {
    console.error(`[google-calendar] deleting the calendar failed: ${(err as Error).message}`);
    return false;
  }
}

/** Works without Google settings and without Google: only the row has to go. */
export async function disconnect(userId: string, withCalendar: boolean): Promise<CalendarDisconnectResult> {
  const { rows } = await pool.query<ConnectionRow>(
    "SELECT id, calendar_id, refresh_token_enc FROM google_calendar_connections WHERE user_id = $1",
    [userId],
  );
  if (rows.length === 0) throw notConnected();
  const calendarDeleted = withCalendar && await tryDeleteCalendar(rows[0]);
  const revoked = await revokeStoredToken(rows[0]);
  await runMutation(({ client }) => removeConnection(client, userId));
  await publishCalendarState(userId);
  return { revoked, calendarDeleted };
}
