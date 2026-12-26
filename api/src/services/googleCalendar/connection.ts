import type { PoolClient } from "pg";
import { GOOGLE_CLIENT, GOOGLE_TOKEN_KEY } from "../../config.js";
import type { CalendarConnectionStatus, CalendarDisconnectResult, CalendarState } from "../../contracts/calendar.js";
import pool from "../../db/pool.js";
import { AppError } from "../../utils/AppError.js";
import { canDecrypt, decryptToken } from "../../utils/tokenEncryption.js";
import { runMutation } from "../mutationRunner.js";
import { deleteCalendar, GoogleError, refreshAccessToken, revokeToken, type GoogleClient } from "./client.js";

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
}

const settings = GOOGLE_CLIENT && GOOGLE_TOKEN_KEY ? { client: GOOGLE_CLIENT, key: GOOGLE_TOKEN_KEY } : null;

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

export async function getCalendarState(userId: string): Promise<CalendarState> {
  if (!settings) return { available: false, connection: null };
  const { rows } = await pool.query<ConnectionStateRow>(
    `SELECT *, (SELECT COUNT(*)::int FROM google_calendar_queue WHERE connection_id = connection.id) AS waiting
       FROM google_calendar_connections connection
      WHERE user_id = $1`,
    [userId],
  );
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
    },
  };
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
  return { revoked, calendarDeleted };
}
