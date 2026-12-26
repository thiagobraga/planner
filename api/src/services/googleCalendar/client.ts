import { z } from "zod";
import { PUBLIC_BASE_URL } from "../../config.js";

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const CALENDARS_URL = "https://www.googleapis.com/calendar/v3/calendars";

const REQUEST_TIMEOUT_MS = 10_000;
const REVOKE_TIMEOUT_MS = 5_000;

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

export async function createCalendar(accessToken: string, summary: string, timeZone: string): Promise<string> {
  const reply = await call(CALENDARS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ summary, timeZone }),
  });
  return parse(calendarSchema, reply).id;
}

export async function deleteCalendar(accessToken: string, calendarId: string): Promise<void> {
  try {
    await call(`${CALENDARS_URL}/${encodeURIComponent(calendarId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch (err) {
    const alreadyGone = err instanceof GoogleError && (err.status === 404 || err.status === 410);
    if (!alreadyGone) throw err;
  }
}
