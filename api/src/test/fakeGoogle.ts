import { createHash, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { vi } from "vitest";
import { PUBLIC_BASE_URL } from "../config.js";
import { createFakeEvents, fakeError, type FakeReply } from "./fakeCalendarEvents.js";

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
const GOOGLE_HOST = /(^|\.)googleapis\.com$/;

interface Consent {
  sub: string;
  email: string;
  scope: string;
  emailVerified: boolean;
  challenge: string;
  redirectUri: string;
}

type Failure = "down" | 400 | 401 | 403 | 429 | 500;

/** Runs once Google has stored a write and before it answers. "lost" drops the answer. */
type AfterEventWrite = (write: { method: string; count: number }) => Promise<"lost" | void> | "lost" | void;

function idToken(clientId: string, consent: Consent): string {
  const claims = {
    iss: "https://accounts.google.com", aud: clientId,
    sub: consent.sub, email: consent.email, email_verified: consent.emailVerified,
  };
  return ["{}", JSON.stringify(claims), "signature"].map((part) => Buffer.from(part).toString("base64url")).join(".");
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString();
}

/**
 * A local server that answers like Google's token, revoke and Calendar
 * endpoints. fetch() calls to googleapis.com reach it; nothing leaves the host.
 */
export async function startFakeGoogle(client: { id: string; secret: string }) {
  const consents = new Map<string, Consent>();
  const refreshTokens = new Map<string, Consent>();
  const accessTokens = new Set<string>();
  const secrets = new Set<string>([client.secret]);
  const calendars = new Map<string, { summary: string; timeZone?: string }>();
  const revoked: string[] = [];
  const failures = new Map<string, Failure>();
  const calls: string[] = [];
  const events = createFakeEvents();
  const eventWriteTimes: number[] = [];
  let beforeTokenReply: (() => Promise<void>) | undefined;
  let afterEventWrite: AfterEventWrite | undefined;

  function issue(prefix: string): string {
    const token = `${prefix}${randomUUID()}`;
    secrets.add(token);
    return token;
  }

  function issueAccessToken(): string {
    const token = issue("ya29.");
    accessTokens.add(token);
    return token;
  }

  function exchangeCode(form: URLSearchParams): [number, object] {
    const code = form.get("code") ?? "";
    const consent = consents.get(code);
    consents.delete(code);
    const verifier = form.get("code_verifier") ?? "";
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    if (!consent || consent.challenge !== challenge || consent.redirectUri !== form.get("redirect_uri")) {
      return [400, { error: "invalid_grant" }];
    }
    const refreshToken = issue("1//");
    refreshTokens.set(refreshToken, consent);
    return [200, {
      access_token: issueAccessToken(), refresh_token: refreshToken, expires_in: 3599,
      token_type: "Bearer", scope: consent.scope, id_token: idToken(client.id, consent),
    }];
  }

  function token(form: URLSearchParams): [number, object] {
    if (form.get("client_id") !== client.id || form.get("client_secret") !== client.secret) {
      return [401, { error: "invalid_client" }];
    }
    if (form.get("grant_type") === "authorization_code") return exchangeCode(form);
    if (!refreshTokens.has(form.get("refresh_token") ?? "")) return [400, { error: "invalid_grant" }];
    return [200, { access_token: issueAccessToken(), expires_in: 3599, token_type: "Bearer" }];
  }

  function revoke(form: URLSearchParams): [number, object] {
    const value = form.get("token") ?? "";
    if (!refreshTokens.delete(value)) return [400, { error: "invalid_token" }];
    revoked.push(value);
    return [200, {}];
  }

  function calendar(req: IncomingMessage, path: string, body: string): FakeReply {
    if (!accessTokens.has(req.headers.authorization?.replace("Bearer ", "") ?? "")) return fakeError(401, "authError");
    if (req.method === "POST" && path === "/calendar/v3/calendars") {
      const id = `${randomUUID()}@group.calendar.google.com`;
      calendars.set(id, JSON.parse(body) as { summary: string; timeZone?: string });
      return [200, { kind: "calendar#calendar", id, summary: calendars.get(id)?.summary }];
    }
    const [id, collection, eventId = ""] = path.replace("/calendar/v3/calendars/", "").split("/").map(decodeURIComponent);
    if (collection === "events" && calendars.has(id)) return events.write(req.method ?? "", id, eventId, body);
    if (!collection && req.method === "DELETE" && calendars.delete(id)) return [204, null];
    return fakeError(404, "notFound");
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const path = new URL(req.url ?? "/", "http://fake").pathname;
    const body = await readBody(req);
    calls.push(`${req.method} ${path}`);
    const isEvent = path.includes("/events");
    if (isEvent) eventWriteTimes.push(Date.now());
    const failure = failures.get(isEvent ? "events" : path);
    if (failure === "down") {
      req.socket.destroy();
      return;
    }
    let reply: FakeReply;
    if (failure) reply = [failure, { error: "backend_error" }];
    else if (path === "/token") reply = token(new URLSearchParams(body));
    else if (path === "/revoke") reply = revoke(new URLSearchParams(body));
    else reply = calendar(req, path, body);
    if (path === "/token") await beforeTokenReply?.();
    if (isEvent && await afterEventWrite?.({ method: req.method ?? "", count: eventWriteTimes.length }) === "lost") {
      req.socket.destroy();
      return;
    }
    res.writeHead(reply[0], { "Content-Type": "application/json" });
    res.end(reply[1] ? JSON.stringify(reply[1]) : undefined);
  }

  const server = createServer((req, res) => void handle(req, res));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const realFetch = globalThis.fetch;
  vi.stubGlobal("fetch", (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    return realFetch(GOOGLE_HOST.test(url.hostname) ? `${origin}${url.pathname}${url.search}` : url, init);
  });

  return {
    calendars,
    calls,
    events,
    eventWriteTimes,
    revoked,
    secrets,

    /** The user's side of Google's page: returns the path Google sends the browser back to. */
    approve(authorizeUrl: string, account: { sub: string; email: string; scope?: string; emailVerified?: boolean }): string {
      const query = new URL(authorizeUrl).searchParams;
      const code = issue("4/");
      consents.set(code, {
        sub: account.sub, email: account.email, emailVerified: account.emailVerified ?? true,
        scope: account.scope ?? `openid https://www.googleapis.com/auth/userinfo.email ${CALENDAR_SCOPE}`,
        challenge: query.get("code_challenge") ?? "", redirectUri: query.get("redirect_uri") ?? "",
      });
      return this.returnPath(authorizeUrl, { code });
    },

    /** A refresh token, for tests that start from a connected account. */
    grant(account: { sub: string; email: string }): string {
      const refreshToken = issue("1//");
      refreshTokens.set(refreshToken, { ...account, scope: CALENDAR_SCOPE, emailVerified: true, challenge: "", redirectUri: "" });
      return refreshToken;
    },

    returnPath(authorizeUrl: string, params: Record<string, string>): string {
      const query = new URL(authorizeUrl).searchParams;
      const target = new URL(query.get("redirect_uri") ?? PUBLIC_BASE_URL);
      target.search = new URLSearchParams({ state: query.get("state") ?? "", ...params }).toString();
      return `${target.pathname}${target.search}`;
    },

    fail(path: "/token" | "/revoke" | "/calendar/v3/calendars" | "events", failure: Failure): void {
      failures.set(path, failure);
    },

    /** Makes every issued refresh token invalid, as when the user removes the app at Google. */
    forgetGrants(): void {
      refreshTokens.clear();
    },

    whileExchanging(work: () => Promise<void>): void {
      beforeTokenReply = work;
    },

    afterEventWrite(work: AfterEventWrite): void {
      eventWriteTimes.length = 0;
      afterEventWrite = work;
    },

    recover(): void {
      failures.clear();
      events.refusedTitles.clear();
      events.options.canReviveDeleted = true;
      beforeTokenReply = undefined;
      afterEventWrite = undefined;
    },

    async stop(): Promise<void> {
      vi.unstubAllGlobals();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

export type FakeGoogle = Awaited<ReturnType<typeof startFakeGoogle>>;
