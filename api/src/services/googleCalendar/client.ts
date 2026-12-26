import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { PUBLIC_BASE_URL } from "../../config.js";
import type { GoogleEvent } from "./mapping.js";

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const CALENDARS_URL = "https://www.googleapis.com/calendar/v3/calendars";

const REQUEST_TIMEOUT_MS = 10_000;
const REVOKE_TIMEOUT_MS = 5_000;
/** Google allows 600 requests a minute for each user. */
const EVENT_WRITE_INTERVAL_MS = 200;

const REDIRECT_URI = `${PUBLIC_BASE_URL}/api/v1/calendar/google/callback`;

/** Reaches only calendars this app created, never the user's own. */
export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";

export interface GoogleClient {
  id: string;
  secret: string;
}

export interface GoogleGrant {
  refreshToken: string;
  scopes: string[];
  sub: string;
  email: string;
}

/** A failed call. Holds Google's short reason, never the request or the reply. */
export class GoogleError extends Error {
  constructor(
    readonly status: number | null,
    readonly reason: string,
    options?: ErrorOptions,
  ) {
    super(`Google answered ${status ?? "nothing"} (${reason})`, options);
    this.name = "GoogleError";
  }
}

/** Google will not take this event as it is. The connection itself works. */
export class EventRefusedError extends Error {}

const reasonSchema = z.union([
  z.object({ error: z.string() }).transform((body) => body.error),
  z.object({ error: z.object({ errors: z.tuple([z.object({ reason: z.string() })], z.unknown()) }) })
    .transform((body) => body.error.errors[0].reason),
]);

const accessSchema = z.object({ access_token: z.string().min(1) });
const grantSchema = z.object({ refresh_token: z.string().min(1), scope: z.string(), id_token: z.string() });
const calendarSchema = z.object({ id: z.string().min(1) });

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) throw new GoogleError(200, "unexpected_reply");
  return result.data;
}

async function call(url: string, init: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<unknown> {
  let status: number;
  let body: unknown;
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    status = response.status;
    const text = await response.text();
    body = text ? JSON.parse(text) : null;
  } catch (err) {
    throw new GoogleError(null, "unreachable", { cause: err });
  }
  if (status >= 300) throw new GoogleError(status, reasonSchema.safeParse(body).data ?? "unknown");
  return body;
}

function postForm(url: string, fields: Record<string, string>, timeoutMs?: number): Promise<unknown> {
  return call(url, { method: "POST", body: new URLSearchParams(fields) }, timeoutMs);
}

export function authorizationUrl(client: GoogleClient, state: string, codeChallenge: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: client.id,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: `openid email ${CALENDAR_SCOPE}`,
    // Google returns a refresh token only for offline access, and on a repeated
    // connect only when consent is asked again.
    access_type: "offline",
    prompt: "consent",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

/**
 * The signature is not checked: OpenID Connect allows that when the token comes
 * straight from Google's token endpoint over TLS.
 */
function readIdToken(client: GoogleClient, idToken: string): { sub: string; email: string } {
  const schema = z.object({
    iss: z.enum(["https://accounts.google.com", "accounts.google.com"]),
    aud: z.literal(client.id),
    sub: z.string().min(1),
    email: z.string().min(1),
    // A password reset trusts a matching email, so an unproven one is refused.
    email_verified: z.literal(true),
  });
  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8"));
  } catch {
    claims = null;
  }
  return parse(schema, claims);
}

export async function exchangeCode(client: GoogleClient, code: string, codeVerifier: string): Promise<GoogleGrant> {
  const reply = await postForm(TOKEN_URL, {
    grant_type: "authorization_code",
    client_id: client.id,
    client_secret: client.secret,
    redirect_uri: REDIRECT_URI,
    code,
    code_verifier: codeVerifier,
  });
  const grant = parse(grantSchema, reply);
  const { sub, email } = readIdToken(client, grant.id_token);
  return { refreshToken: grant.refresh_token, scopes: grant.scope.split(" "), sub, email };
}

export async function refreshAccessToken(client: GoogleClient, refreshToken: string): Promise<string> {
  const reply = await postForm(TOKEN_URL, {
    grant_type: "refresh_token",
    client_id: client.id,
    client_secret: client.secret,
    refresh_token: refreshToken,
  });
  return parse(accessSchema, reply).access_token;
}

export async function revokeToken(token: string): Promise<void> {
  await postForm(REVOKE_URL, { token }, REVOKE_TIMEOUT_MS);
}

function callCalendar(accessToken: string, method: string, path: string, body?: object): Promise<unknown> {
  return call(`${CALENDARS_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
}

export const isGone = (err: unknown) => err instanceof GoogleError && (err.status === 404 || err.status === 410);

export async function createCalendar(accessToken: string, summary: string, timeZone: string): Promise<string> {
  return parse(calendarSchema, await callCalendar(accessToken, "POST", "", { summary, timeZone })).id;
}

export async function deleteCalendar(accessToken: string, calendarId: string): Promise<void> {
  try {
    await callCalendar(accessToken, "DELETE", `/${encodeURIComponent(calendarId)}`);
  } catch (err) {
    if (!isGone(err)) throw err;
  }
}

function newEvent(id: string, { recurrence, ...event }: GoogleEvent): object {
  return { id, ...event, ...(recurrence.length > 0 && { recurrence }) };
}

/** Google merges a patch into the event it has, so what the event no longer has is cleared by name. */
function eventPatch({ summary, start, end, recurrence }: GoogleEvent): object {
  const cleared = { date: null, dateTime: null, timeZone: null };
  return {
    summary,
    start: { ...cleared, ...start },
    end: { ...cleared, ...end },
    recurrence: recurrence.length > 0 ? recurrence : null,
    // Brings back an event the user deleted in Google.
    status: "confirmed",
  };
}

/** 4xx answers that are about the token, the quota or the calendar, not about the event sent. */
const NOT_ABOUT_THE_EVENT = new Set([401, 403, 404, 408, 410, 429]);

export type OpenCalendar = ReturnType<typeof openCalendar>;

/** The events of one calendar, written no faster than Google allows. */
export function openCalendar(accessToken: string, calendarId: string) {
  const eventsPath = `/${encodeURIComponent(calendarId)}/events`;
  let nextWriteAt = 0;

  /** False when Google answers with one of the `expected` statuses. */
  async function write(expected: number[], method: string, path: string, body?: object): Promise<boolean> {
    await sleep(Math.max(0, nextWriteAt - Date.now()));
    nextWriteAt = Date.now() + EVENT_WRITE_INTERVAL_MS;
    try {
      await callCalendar(accessToken, method, `${eventsPath}${path}`, body);
      return true;
    } catch (err) {
      if (!(err instanceof GoogleError) || err.status === null) throw err;
      if (expected.includes(err.status)) return false;
      if (err.status >= 500 || NOT_ABOUT_THE_EVENT.has(err.status)) throw err;
      throw new EventRefusedError(err.message);
    }
  }

  return {
    /** False when the id is taken. */
    insert: (id: string, event: GoogleEvent) => write([409], "POST", "", newEvent(id, event)),
    /** False when Google no longer has the event. */
    patch: (id: string, event: GoogleEvent) => write([404, 410], "PATCH", `/${id}`, eventPatch(event)),
    /** False when the event was already gone. */
    remove: (id: string) => write([404, 410], "DELETE", `/${id}`),
  };
}
