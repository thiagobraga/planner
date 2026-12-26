import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import request from "supertest";

const CLIENT = vi.hoisted(() => {
  const client = { id: "client-id.apps.googleusercontent.com", secret: "GOCSPX-client-secret" };
  process.env.GOOGLE_CLIENT_ID = client.id;
  process.env.GOOGLE_CLIENT_SECRET = client.secret;
  process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
  return client;
});

// This file alone sends more than the 100 requests a minute one address may send.
vi.mock("../../config.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../config.js")>()),
  DISABLE_RATE_LIMITS_IN_DEV: true,
}));

import app from "../../index.js";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { PUBLIC_BASE_URL } from "../../config.js";
import { deleteUserAccount } from "../../services/accountService.js";
import { createPersonalToken } from "../../services/apiTokenService.js";
import { confirmPasswordReset } from "../../services/authService.js";
import { buildCookieName, createSession } from "../../services/sessionService.js";
import { updatePreferences } from "../../services/preferencesService.js";
import { createTask } from "../../services/taskService.js";
import { startFakeGoogle, type FakeGoogle } from "../../test/fakeGoogle.js";
import { createTestUserWithCollection } from "../../test/fixtures.js";
import { encryptToken } from "../../utils/tokenEncryption.js";

const SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
const CALLBACK = "/api/v1/calendar/google/callback";
const SETTINGS = `${PUBLIC_BASE_URL}/settings/integrations`;
const START = { calendarName: "Planner", syncEvents: true, syncTasks: true, syncNotes: false };

type User = Awaited<ReturnType<typeof createTestUserWithCollection>> & { cookie: string; email: string };

let google: FakeGoogle;
let user: User;
let users: User[];
let output: string[];
const account = () => ({ sub: `sub-${user.userId}`, email: user.email });

async function newUser(): Promise<User> {
  const created = await createTestUserWithCollection();
  const cookie = `${buildCookieName()}=${await createSession(created.userId)}`;
  const next = { ...created, cookie, email: `fixture-${created.userId}@example.com` };
  users.push(next);
  return next;
}

async function write(method: "post" | "patch", path: string, body: object = {}, cookie = user.cookie) {
  const primer = await request(app).get("/api/v1/calendar").set("Cookie", cookie);
  const csrf = (primer.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith("planner_csrf="))!.split(";")[0];
  return request(app)[method](`/api/v1/calendar${path}`)
    .set("Cookie", [cookie, csrf])
    .set("X-XSRF-TOKEN", decodeURIComponent(csrf.split("=")[1]).split(":")[0])
    .send(body);
}

async function authorizeUrl(cookie = user.cookie): Promise<string> {
  const res = await write("post", "/connect", {}, cookie);
  expect(res.status).toBe(200);
  return res.body.url as string;
}

const comeBack = (path: string, cookie = user.cookie) => request(app).get(path).set("Cookie", cookie);

async function connect(as: Parameters<FakeGoogle["approve"]>[1] = account()): Promise<string | undefined> {
  const res = await comeBack(google.approve(await authorizeUrl(), as));
  expect(res.status).toBe(302);
  return res.headers.location;
}

const outcome = (name: string) => `${SETTINGS}?calendar=${name}`;
const state = async (cookie = user.cookie) => (await request(app).get("/api/v1/calendar").set("Cookie", cookie)).body;

async function row(userId = user.userId) {
  const { rows } = await pool.query("SELECT * FROM google_calendar_connections WHERE user_id = $1", [userId]);
  return rows[0];
}

async function queuedTitles(): Promise<string[]> {
  const { rows } = await pool.query<{ title: string }>(
    `SELECT tasks.title FROM google_calendar_queue queue
       JOIN google_calendar_connections connection ON connection.id = queue.connection_id
       JOIN tasks ON tasks.id = queue.task_id
      WHERE connection.user_id = $1 ORDER BY tasks.title`,
    [user.userId],
  );
  return rows.map(({ title }) => title);
}

const clearQueue = () =>
  pool.query(
    "DELETE FROM google_calendar_queue WHERE connection_id IN (SELECT id FROM google_calendar_connections WHERE user_id = $1)",
    [user.userId],
  );

function day(offset: number): string {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
}

describe("Google Calendar connection (fake Google, real PostgreSQL and Redis)", () => {
  beforeAll(async () => {
    await connectRedis();
    google = await startFakeGoogle(CLIENT);
  });

  afterAll(async () => {
    await google.stop();
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });

  beforeEach(async () => {
    users = [];
    output = [];
    for (const level of ["log", "warn", "error"] as const) {
      vi.spyOn(console, level).mockImplementation((...args) => void output.push(args.map(String).join(" ")));
    }
    user = await newUser();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    google.recover();
    for (const { userId, cleanup } of users) {
      const connection = await row(userId);
      await cleanup();
      if (connection) await pool.query("DELETE FROM google_calendar_queue WHERE connection_id = $1", [connection.id]);
    }
    const leaked = [...google.secrets].filter((secret) => output.some((line) => line.includes(secret)));
    expect(leaked, "tokens, codes or the client secret in the log").toEqual([]);
  });

  describe("connect", () => {
    it("asks Google for offline access to its own calendars, with PKCE", async () => {
      const url = new URL(await authorizeUrl());
      expect(`${url.origin}${url.pathname}`).toBe("https://accounts.google.com/o/oauth2/v2/auth");
      expect(Object.fromEntries(url.searchParams)).toEqual({
        client_id: CLIENT.id,
        redirect_uri: `${PUBLIC_BASE_URL}${CALLBACK}`,
        response_type: "code",
        scope: `openid email ${SCOPE}`,
        access_type: "offline",
        prompt: "consent",
        state: expect.stringMatching(/^[\w-]{43}$/),
        code_challenge: expect.stringMatching(/^[\w-]{43}$/),
        code_challenge_method: "S256",
      });
    });

    it("stores the connection with an encrypted token and sends nothing yet", async () => {
      expect(await state()).toEqual({ available: true, connection: null });
      const callback = await comeBack(google.approve(await authorizeUrl(), account()));

      expect(callback.headers.location).toBe(outcome("connected"));
      expect(callback.headers["cache-control"]).toBe("no-store");
      expect(callback.headers["referrer-policy"]).toBe("no-referrer");
      expect(await state()).toEqual({
        available: true,
        connection: {
          status: "setup", googleEmail: user.email, calendarName: null, lastSyncedAt: null,
          waiting: 0, failedCount: 0, failedItems: [],
          syncEvents: true, syncTasks: true, syncNotes: false,
        },
      });
      const stored = JSON.stringify(await row());
      expect([...google.secrets].filter((secret) => stored.includes(secret))).toEqual([]);
      expect(google.calendars.size).toBe(0);
    });

    it("stores nothing when the user cancels", async () => {
      const callback = await comeBack(google.returnPath(await authorizeUrl(), { error: "access_denied" }));
      expect(callback.headers.location).toBe(outcome("cancelled"));
      expect(await row()).toBeUndefined();
    });

    it("stores nothing when the calendar permission is unticked", async () => {
      expect(await connect({ ...account(), scope: "openid email" })).toBe(outcome("permission_missing"));
      expect(await row()).toBeUndefined();
    });

    it("stores nothing for an email Google has not verified", async () => {
      expect(await connect({ ...account(), emailVerified: false })).toBe(outcome("failed"));
      expect(await row()).toBeUndefined();
    });

    it("stores nothing when Google cannot be reached", async () => {
      google.fail("/token", "down");
      expect(await connect()).toBe(outcome("failed"));
      expect(await row()).toBeUndefined();
    });

    it("accepts each return from Google once", async () => {
      const path = google.approve(await authorizeUrl(), account());
      expect((await comeBack(path)).headers.location).toBe(outcome("connected"));
      const exchanges = google.calls.length;

      expect((await comeBack(path)).headers.location).toBe(outcome("expired"));
      expect(google.calls).toHaveLength(exchanges);
    });

    it.each([["is missing", ""], ["was never issued", "made-up"]])("refuses a return whose state %s", async (_case, value) => {
      const exchanges = google.calls.length;
      const callback = await comeBack(`${CALLBACK}?code=4%2Fstolen&state=${value}`);
      expect(callback.headers.location).toBe(outcome("expired"));
      expect(google.calls).toHaveLength(exchanges);
    });

    it("refuses a return started in another session", async () => {
      const victim = await newUser();
      const path = google.approve(await authorizeUrl(), account());

      expect((await comeBack(path, victim.cookie)).headers.location).toBe(outcome("expired"));
      expect(await row(victim.userId)).toBeUndefined();
      expect(await row()).toBeUndefined();
    });

    it("sends a signed-out browser to the login page and stores nothing", async () => {
      const path = google.approve(await authorizeUrl(), account());
      const callback = await request(app).get(path);
      expect(callback.status).toBe(302);
      expect(callback.headers.location).toBe(`${PUBLIC_BASE_URL}/login?next=%2Fsettings%2Fintegrations`);
      expect(callback.headers["cache-control"]).toBe("no-store");
      expect(await row()).toBeUndefined();
    });

    it("stores nothing when the session ends while Google answers", async () => {
      google.whileExchanging(async () => {
        await pool.query("DELETE FROM sessions WHERE user_id = $1", [user.userId]);
      });
      expect(await connect()).toBe(outcome("expired"));
      expect(await row()).toBeUndefined();
    });
  });

  describe("reconnect", () => {
    it("refuses another Google account and keeps the first one", async () => {
      await connect();
      const before = await row();

      expect(await connect({ sub: "someone-else", email: "else@example.com" })).toBe(outcome("other_account"));
      expect(await row()).toEqual(before);
    });

    it("resumes a started connection with the same account", async () => {
      await connect();
      await write("post", "/start", START);
      const before = await row();
      await pool.query(
        "UPDATE google_calendar_connections SET status = 'needs_reconnect', failures = 3, retry_at = NOW() + INTERVAL '1 hour' WHERE id = $1",
        [before.id],
      );

      expect(await connect({ ...account(), email: "renamed@example.com" })).toBe(outcome("connected"));
      const after = await row();
      expect(after).toMatchObject({
        id: before.id, status: "active", google_email: "renamed@example.com", calendar_id: before.calendar_id,
        failures: 0, retry_at: null,
      });
      expect(after.refresh_token_enc).not.toBe(before.refresh_token_enc);
    });

    it("goes back to setup when syncing had not started", async () => {
      await connect();
      await pool.query("UPDATE google_calendar_connections SET status = 'needs_reconnect' WHERE user_id = $1", [user.userId]);
      await connect();
      expect((await state()).connection.status).toBe("setup");
    });
  });

  describe("start", () => {
    beforeEach(async () => {
      const add = (title: string, type: "event" | "task" | "note", dueDate: string | null) =>
        createTask(user.userId, { title, type, dueDate, collectionId: user.collectionId });
      await add("event", "event", day(1));
      await add("task", "task", day(-29));
      await add("note", "note", day(1));
      await add("undated", "task", null);
      await add("old", "event", day(-40));
      await connect();
    });

    it("creates the calendar and queues the chosen dated items", async () => {
      await pool.query(
        "INSERT INTO preferences (user_id, time_zone) VALUES ($1, 'America/Sao_Paulo') ON CONFLICT (user_id) DO UPDATE SET time_zone = EXCLUDED.time_zone",
        [user.userId],
      );
      const res = await write("post", "/start", { ...START, calendarName: "  Journal " });

      expect(res.status).toBe(200);
      expect(res.body.connection).toMatchObject({ status: "active", calendarName: "Journal", waiting: 2 });
      expect(await queuedTitles()).toEqual(["event", "task"]);
      expect(google.calendars.get((await row()).calendar_id)).toEqual({ summary: "Journal", timeZone: "America/Sao_Paulo" });
    });

    it("creates one calendar however often it is sent", async () => {
      const before = google.calendars.size;
      const [first, second] = await Promise.all([write("post", "/start", START), write("post", "/start", START)]);
      expect([first.status, second.status].sort()).toEqual([200, 409]);
      expect((await write("post", "/start", START)).body.error.code).toBe("CALENDAR_ALREADY_STARTED");
      expect(google.calendars.size).toBe(before + 1);
    });

    it("can be sent again after Google failed", async () => {
      google.fail("/calendar/v3/calendars", 500);
      const failed = await write("post", "/start", START);
      expect(failed.status).toBe(502);
      expect(failed.body.error.code).toBe("GOOGLE_UNAVAILABLE");
      expect((await state()).connection.status).toBe("setup");

      google.recover();
      expect((await write("post", "/start", START)).status).toBe(200);
    });

    it("asks for a reconnect when Google refuses the token", async () => {
      google.forgetGrants();
      const res = await write("post", "/start", START);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("CALENDAR_NEEDS_RECONNECT");
      expect((await state()).connection.status).toBe("needs_reconnect");
    });

    it.each([
      ["an empty name", { ...START, calendarName: " " }],
      ["a long name", { ...START, calendarName: "x".repeat(101) }],
      ["a choice that is not a boolean", { ...START, syncTasks: "yes" }],
      ["a missing choice", { calendarName: "Planner", syncEvents: true }],
    ])("rejects %s", async (_case, body) => {
      const res = await write("post", "/start", body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect((await row()).status).toBe("setup");
    });

    it("queues the items of a type that is turned on or off", async () => {
      await write("post", "/start", START);
      await clearQueue();

      const res = await write("patch", "", { syncTasks: false, syncNotes: true, syncEvents: true });
      expect(res.status).toBe(200);
      expect(res.body.connection).toMatchObject({ syncEvents: true, syncTasks: false, syncNotes: true });
      expect(await queuedTitles()).toEqual(["note", "task"]);
      expect((await write("patch", "", { syncTasks: 1 })).status).toBe(400);
    });

    it("counts, before syncing starts, the items each choice would send", async () => {
      await createTask(user.userId, { title: "second event", type: "event", dueDate: day(-30), collectionId: user.collectionId });
      const counts = (await request(app).get("/api/v1/calendar/counts").set("Cookie", user.cookie)).body;
      expect(counts).toEqual({ syncEvents: 2, syncTasks: 1, syncNotes: 1 });

      const started = await write("post", "/start", { ...START, syncNotes: true });
      expect(started.body.connection.waiting).toBe(4);
      expect(await queuedTitles()).toHaveLength(4);
      expect((await request(app).get("/api/v1/calendar/counts").set("Cookie", user.cookie)).body).toEqual(counts);
    });

    it("queues only the timed items without a zone of their own when the preference changes", async () => {
      const at = (title: string, dueTimezone: string | null, dueTime: string | null = "09:00") =>
        createTask(user.userId, { title, dueDate: day(1), dueTime, dueTimezone, collectionId: user.collectionId });
      await at("no zone", null);
      await at("own zone", "Europe/Lisbon");
      await at("not a zone", "Mars/Olympus");
      await at("all day", null, null);
      await pool.query("INSERT INTO preferences (user_id, time_zone) VALUES ($1, 'UTC')", [user.userId]);
      await write("post", "/start", START);
      await clearQueue();

      await updatePreferences(user.userId, { theme: "dark" });
      expect(await queuedTitles()).toEqual([]);
      await updatePreferences(user.userId, { timeZone: "America/Sao_Paulo" });
      expect(await queuedTitles()).toEqual(["no zone", "not a zone"]);
    });

    it("tries waiting items again at once", async () => {
      await write("post", "/start", START);
      const { id } = await row();
      await pool.query("UPDATE google_calendar_queue SET attempts = 8, next_attempt_at = NOW() + INTERVAL '1 hour' WHERE connection_id = $1", [id]);
      await pool.query("UPDATE google_calendar_connections SET failures = 4, retry_at = NOW() + INTERVAL '1 hour' WHERE id = $1", [id]);

      expect((await write("post", "/retry")).status).toBe(200);
      const { rows } = await pool.query("SELECT DISTINCT attempts, next_attempt_at <= NOW() AS due FROM google_calendar_queue WHERE connection_id = $1", [id]);
      expect(rows).toEqual([{ attempts: 0, due: true }]);
      expect(await row()).toMatchObject({ failures: 0, retry_at: null });
    });
  });

  describe("create the calendar again", () => {
    beforeEach(async () => {
      await createTask(user.userId, { title: "Dentist", dueDate: day(1), collectionId: user.collectionId });
      await connect();
      await write("post", "/start", { ...START, calendarName: "Journal" });
      await clearQueue();
      const { id, calendar_id: calendarId } = await row();
      google.calendars.delete(calendarId);
      await pool.query("INSERT INTO google_calendar_links (connection_id, task_id, google_event_id, base) SELECT $1, id, 'old', '{}' FROM tasks WHERE collection_id = $2", [id, user.collectionId]);
      await pool.query("UPDATE google_calendar_connections SET status = 'calendar_missing' WHERE id = $1", [id]);
    });

    it("makes one calendar with the same name and sends everything to it", async () => {
      const { calendar_id: oldId, sync_from: syncFrom } = await row();
      const before = google.calendars.size;
      const replies = await Promise.all([write("post", "/recreate"), write("post", "/recreate")]);
      expect(replies.map((res) => res.status).sort()).toEqual([200, 409]);

      const { id, calendar_id: newId, sync_from: newSyncFrom } = await row();
      expect(newId).not.toBe(oldId);
      expect(newSyncFrom).toEqual(syncFrom);
      expect(google.calendars.size).toBe(before + 1);
      expect(google.calendars.get(newId)?.summary).toBe("Journal");
      expect((await state()).connection).toMatchObject({ status: "active", calendarName: "Journal", waiting: 1 });
      const { rows } = await pool.query("SELECT 1 FROM google_calendar_links WHERE connection_id = $1", [id]);
      expect(rows).toEqual([]);
    });

    it("still reports the missing calendar when Google fails", async () => {
      google.fail("/calendar/v3/calendars", 500);
      expect((await write("post", "/recreate")).body.error.code).toBe("GOOGLE_UNAVAILABLE");
      expect((await state()).connection.status).toBe("calendar_missing");
      google.recover();
      expect((await write("post", "/recreate")).status).toBe(200);
    });
  });

  it("sends each new state to the user's other tabs", async () => {
    const published: { userId: string; entityType: string; payload: unknown }[] = [];
    await redisSubClient.subscribe("sync", (message) => { published.push(JSON.parse(message)); });
    const lastPublished = () =>
      published.filter((event) => event.userId === user.userId && event.entityType === "calendar_connection").at(-1)?.payload;
    try {
      await connect();
      await vi.waitFor(async () => expect(lastPublished()).toMatchObject({ connection: { status: "setup" } }));
      for (const change of [
        () => write("post", "/start", START),
        () => write("patch", "", { syncNotes: true }),
        () => write("post", "/retry"),
      ]) {
        published.length = 0;
        const { body } = await change();
        await vi.waitFor(() => expect(lastPublished()).toEqual(body));
      }
      await write("post", "/disconnect");
      await vi.waitFor(() => expect(lastPublished()).toEqual({ available: true, connection: null }));
    } finally {
      await redisSubClient.unsubscribe("sync");
    }
  });

  describe("disconnect", () => {
    beforeEach(async () => {
      await createTask(user.userId, { title: "Dentist", dueDate: day(1), collectionId: user.collectionId });
      await connect();
      await write("post", "/start", START);
    });

    async function expectNothingLeft(connectionId: string): Promise<void> {
      expect(await row()).toBeUndefined();
      const { rows } = await pool.query("SELECT 1 FROM google_calendar_queue WHERE connection_id = $1", [connectionId]);
      expect(rows).toEqual([]);
    }

    it("revokes access at Google and removes every row, but keeps the calendar", async () => {
      const { id, calendar_id: calendarId } = await row();
      const revoked = google.revoked.length;

      const res = await write("post", "/disconnect");
      expect(res.body).toEqual({ revoked: true, calendarDeleted: false });
      expect(google.revoked).toHaveLength(revoked + 1);
      expect(google.calendars.has(calendarId)).toBe(true);
      await expectNothingLeft(id);
      expect((await write("post", "/disconnect")).status).toBe(404);
    });

    it("deletes the calendar too when asked", async () => {
      const { calendar_id: calendarId } = await row();
      const res = await write("post", "/disconnect", { deleteCalendar: true });
      expect(res.body).toEqual({ revoked: true, calendarDeleted: true });
      expect(google.calendars.has(calendarId)).toBe(false);
    });

    it.each(["down", 500] as const)("still removes every row when Google fails (%s)", async (failure) => {
      const { id } = await row();
      google.fail("/token", failure);
      google.fail("/revoke", failure);

      const res = await write("post", "/disconnect", { deleteCalendar: true });
      expect(res.body).toEqual({ revoked: false, calendarDeleted: false });
      await expectNothingLeft(id);
    });

    it("works, and asks for a reconnect until then, when the token has an unknown key", async () => {
      const { id } = await row();
      const foreign = encryptToken(Buffer.alloc(32, 1), "1//old", id);
      await pool.query("UPDATE google_calendar_connections SET refresh_token_enc = $1 WHERE id = $2", [foreign, id]);

      expect((await state()).connection.status).toBe("needs_reconnect");
      expect(await row()).toMatchObject({ status: "active", refresh_token_enc: foreign });

      expect((await write("post", "/disconnect")).body).toEqual({ revoked: false, calendarDeleted: false });
      await expectNothingLeft(id);
      expect(output.join("\n")).toContain(foreign.split(".")[0]);
    });

    it("happens when the account is deleted, whatever Google answers", async () => {
      const { id } = await row();
      const revoked = google.revoked.length;
      await deleteUserAccount(user.userId);
      expect(google.revoked).toHaveLength(revoked + 1);
      await expectNothingLeft(id);
    });

    it("does not stop account deletion when Google is down", async () => {
      const { id } = await row();
      google.fail("/revoke", "down");
      await deleteUserAccount(user.userId);
      await expectNothingLeft(id);
    });
  });

  describe("password reset", () => {
    async function resetPassword(): Promise<void> {
      const token = crypto.randomBytes(32).toString("hex");
      await pool.query(
        "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '1 hour')",
        [user.userId, crypto.createHash("sha256").update(token).digest("hex")],
      );
      await confirmPasswordReset(token, "Correct-horse-battery-staple-2");
    }

    it("removes and revokes a connection to another email", async () => {
      await connect({ sub: "intruder", email: "intruder@example.com" });
      const revoked = google.revoked.length;
      await resetPassword();
      expect(await row()).toBeUndefined();
      expect(google.revoked).toHaveLength(revoked + 1);
    });

    it("keeps a connection to the account's own email, in any case", async () => {
      await connect({ ...account(), email: user.email.toUpperCase() });
      const before = await row();
      const revoked = google.revoked.length;
      await resetPassword();
      expect(await row()).toEqual(before);
      expect(google.revoked).toHaveLength(revoked);
    });
  });

  it("refuses API tokens on every route", async () => {
    const { rawToken } = await createPersonalToken(user.userId, { name: "agent", scopes: ["read", "write"], expiresInDays: 30 });
    const send = (method: "get" | "post" | "patch", path: string) =>
      request(app)[method](`/api/v1/calendar${path}`).set("Authorization", `Bearer ${rawToken}`).send(method === "get" ? undefined : {});
    const replies = await Promise.all([
      send("get", ""), send("post", "/connect"), send("post", "/start"),
      send("patch", ""), send("post", "/retry"), send("post", "/disconnect"),
      send("get", "/counts"), send("post", "/recreate"),
    ]);
    expect(replies.map((res) => [res.status, res.body.error.code])).toEqual(replies.map(() => [403, "SESSION_REQUIRED"]));
  });

  it("answers 404 when there is nothing to change", async () => {
    const replies = await Promise.all([
      write("post", "/start", START), write("patch", "", { syncTasks: true }), write("post", "/retry"), write("post", "/disconnect"),
    ]);
    expect(replies.map((res) => res.status)).toEqual([404, 404, 404, 404]);
    expect((await write("post", "/recreate")).status).toBe(404);
    expect((await request(app).get("/api/v1/calendar/counts").set("Cookie", user.cookie)).status).toBe(404);
  });
});
