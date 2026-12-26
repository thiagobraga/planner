import crypto from "node:crypto";
import { CSRF_SECRET } from "../../config.js";
import type { CalendarConnectResult } from "../../contracts/calendar.js";
import { redisClient } from "../../db/redis.js";
import type { SessionContext } from "../../types/auth.js";
import { encryptToken } from "../../utils/tokenEncryption.js";
import { runMutation } from "../mutationRunner.js";
import { generateRawToken, hashToken } from "../sessionService.js";
import { authorizationUrl, CALENDAR_SCOPE, exchangeCode, type GoogleGrant } from "./client.js";
import { publishCalendarState, requireSettings } from "./connection.js";

const STATE_TTL_SECONDS = 600;

type Session = Pick<SessionContext, "userId" | "sessionId">;

const stateKey = (state: string) => `google-calendar:state:${hashToken(state)}`;

/** Derived from the state, so the PKCE secret is never stored or sent to the browser. */
function codeVerifierFor(state: string): string {
  return crypto.createHmac("sha256", CSRF_SECRET).update(`google-calendar-pkce:${state}`).digest("base64url");
}

export async function beginConnect(sessionId: number): Promise<string> {
  const { client } = requireSettings();
  const state = generateRawToken();
  await redisClient.set(stateKey(state), String(sessionId), { expiration: { type: "EX", value: STATE_TTL_SECONDS } });
  const challenge = crypto.createHash("sha256").update(codeVerifierFor(state)).digest("base64url");
  return authorizationUrl(client, state, challenge);
}

function saveConnection(session: Session, grant: GoogleGrant): Promise<CalendarConnectResult> {
  const { key } = requireSettings();
  return runMutation(async ({ client }) => {
    // A password reset or account deletion locks the user and ends the session.
    // Waiting for it here keeps a late reply from Google from connecting again.
    await client.query("SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE", [session.userId]);
    const live = await client.query("SELECT 1 FROM sessions WHERE id = $1 AND revoked_at IS NULL", [session.sessionId]);
    if (live.rows.length === 0) return "expired";

    const { rows } = await client.query<{ id: string; google_sub: string }>(
      "SELECT id, google_sub FROM google_calendar_connections WHERE user_id = $1",
      [session.userId],
    );
    const existing = rows.at(0);
    if (existing && existing.google_sub !== grant.sub) return "other_account";

    const id = existing?.id ?? crypto.randomUUID();
    await client.query(
      `INSERT INTO google_calendar_connections (id, user_id, google_sub, google_email, refresh_token_enc, scopes)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id) DO UPDATE SET
         google_email = EXCLUDED.google_email,
         refresh_token_enc = EXCLUDED.refresh_token_enc,
         scopes = EXCLUDED.scopes,
         status = CASE
           WHEN google_calendar_connections.status <> 'needs_reconnect' THEN google_calendar_connections.status
           WHEN google_calendar_connections.calendar_id IS NULL THEN 'setup'
           ELSE 'active'
         END,
         failures = 0,
         retry_at = NULL`,
      [id, session.userId, grant.sub, grant.email, encryptToken(key, grant.refreshToken, id), grant.scopes],
    );
    return "connected";
  });
}

/** Handles the browser's return from Google. The state is spent before anything else is read. */
export async function completeConnect(session: Session, query: URLSearchParams): Promise<CalendarConnectResult> {
  const { client } = requireSettings();
  const state = query.get("state") ?? "";
  const startedBy = await redisClient.getDel(stateKey(state));
  if (startedBy !== String(session.sessionId)) return "expired";

  if (query.get("error") === "access_denied") return "cancelled";
  const code = query.get("code");
  if (!code) return "failed";

  const grant = await exchangeCode(client, code, codeVerifierFor(state));
  if (!grant.scopes.includes(CALENDAR_SCOPE)) return "permission_missing";
  const result = await saveConnection(session, grant);
  if (result === "connected") await publishCalendarState(session.userId);
  return result;
}
