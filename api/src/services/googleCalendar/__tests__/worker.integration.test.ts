import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { CLIENT, KEY, mine, pace } = vi.hoisted(() => {
  const client = { id: "client-id.apps.googleusercontent.com", secret: "GOCSPX-client-secret" };
  const key = Buffer.alloc(32, 9);
  process.env.GOOGLE_CLIENT_ID = client.id;
  process.env.GOOGLE_CLIENT_SECRET = client.secret;
  process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = key.toString("base64");
  return { CLIENT: client, KEY: key, mine: new Set<string>(), pace: { isReal: false } };
});

// Other test files keep connections in the same database.
vi.mock("../queue.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("../queue.js")>();
  return { ...original, dueConnections: async () => (await original.dueConnections()).filter((id) => mine.has(id)) };
});

vi.mock("node:timers/promises", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:timers/promises")>();
  return { ...original, setTimeout: (ms: number) => pace.isReal ? original.setTimeout(ms) : Promise.resolve() };
});

import type { CalendarState } from "../../../contracts/calendar.js";
import type { SyncEvent } from "../../../contracts/sync.js";
import pool from "../../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../../db/redis.js";
import { startFakeGoogle, type FakeGoogle } from "../../../test/fakeGoogle.js";
import { createTestUserWithCollection } from "../../../test/fixtures.js";
import { encryptToken } from "../../../utils/tokenEncryption.js";
import { completeTask, createTask, deleteTask, updateTask } from "../../taskService.js";
import { retryNow, startSync, updateChoices } from "../choices.js";
import { disconnect, getCalendarState } from "../connection.js";
import { startCalendarWorker, syncDue } from "../worker.js";

type User = Awaited<ReturnType<typeof createTestUserWithCollection>>;
type NewItem = Partial<Parameters<typeof createTask>[1]>;

let google: FakeGoogle;
let user: User;
let stranger: User;
let connectionId: string;
let output: string[];

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const add = (title: string, over: NewItem = {}) =>
  createTask(user.userId, { title, type: "event", dueDate: day(1), collectionId: user.collectionId, ...over });

/** Connects the account and starts syncing, as Settings does. */
async function start(choices: Partial<Parameters<typeof updateChoices>[1] & object> = {}): Promise<void> {
  connectionId = randomUUID();
  mine.add(connectionId);
  const token = google.grant({ sub: `sub-${user.userId}`, email: "owner@example.com" });
  await pool.query(
    `INSERT INTO google_calendar_connections (id, user_id, google_sub, google_email, refresh_token_enc, scopes)
     VALUES ($1, $2, $3, 'owner@example.com', $4, '{}')`,
    [connectionId, user.userId, `sub-${user.userId}`, encryptToken(KEY, token, connectionId)],
  );
  await startSync(user.userId, { calendarName: "Planner", syncEvents: true, syncTasks: true, syncNotes: false, ...choices });
}

async function connection() {
  const { rows } = await pool.query("SELECT * FROM google_calendar_connections WHERE id = $1", [connectionId]);
  return rows[0];
}

const change = (assignments: string) =>
  pool.query(`UPDATE google_calendar_connections SET ${assignments} WHERE id = $1`, [connectionId]);

const visible = async () => google.events.visible((await connection()).calendar_id);
const titles = async () => (await visible()).map(({ summary }) => summary).sort();
const state = async () => (await getCalendarState(user.userId)).connection!;

async function minutesToRetry(): Promise<number> {
  return Math.round(((await connection()).retry_at.getTime() - Date.now()) / 60_000);
}

/** A promise the test settles, to hold Google's answer back. */
function gate() {
  let open = () => {};
  const opened = new Promise<void>((resolve) => { open = resolve; });
  return { open, opened };
}

describe("Google Calendar worker (fake Google, real PostgreSQL and Redis)", () => {
  beforeAll(async () => {
    await connectRedis();
    google = await startFakeGoogle(CLIENT);
  });

  afterAll(async () => {
    await google.stop();
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });

  beforeEach(async () => {
    output = [];
    for (const level of ["log", "warn", "error"] as const) {
      vi.spyOn(console, level).mockImplementation((...args) => void output.push(args.map(String).join(" ")));
    }
    pace.isReal = false;
    user = await createTestUserWithCollection();
    stranger = await createTestUserWithCollection();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    google.recover();
    mine.clear();
    await user.cleanup();
    await stranger.cleanup();
    await pool.query("DELETE FROM google_calendar_queue WHERE connection_id = $1", [connectionId]);
    const leaked = [...google.secrets].filter((secret) => output.some((line) => line.includes(secret)));
    expect(leaked, "tokens or the client secret in the log").toEqual([]);
  });

  describe("what Google receives", () => {
    it("is the title, date, time, duration and repeat rule, and nothing else", async () => {
      await pool.query("INSERT INTO preferences (user_id, time_zone) VALUES ($1, 'America/Sao_Paulo')", [user.userId]);
      const task = await add("Dentist", {
        description: "Private notes", priority: 1, dueTime: "09:00", durationMinutes: 45, deadlineDate: day(5),
        recurrenceRule: { type: "daily", interval: 2 },
      });
      await start();
      await syncDue();

      expect(await visible()).toEqual([{
        id: `${task.id.replaceAll("-", "")}0`,
        status: "confirmed",
        summary: "Dentist",
        start: { dateTime: `${day(1)}T09:00:00`, timeZone: "America/Sao_Paulo" },
        end: { dateTime: `${day(1)}T09:45:00`, timeZone: "America/Sao_Paulo" },
        recurrence: ["RRULE:FREQ=DAILY;INTERVAL=2"],
      }]);
      expect(await state()).toMatchObject({ status: "active", waiting: 0, lastSyncedAt: expect.any(String) });
    });

    it("is only what the user chose, owns and dated since the start", async () => {
      await add("event");
      await add("task", { type: "task" });
      await add("note", { type: "note" });
      await add("undated", { dueDate: null });
      await add("old", { dueDate: day(-40) });
      await createTask(stranger.userId, { title: "not mine", dueDate: day(1), collectionId: stranger.collectionId });
      await start({ syncTasks: false });
      await add("added later");
      await syncDue();

      expect(await titles()).toEqual(["added later", "event"]);
    });

    it("follows edits, also from a time to a whole day and back", async () => {
      const task = await add("Dentist", { dueTime: "09:00", recurrenceRule: { type: "daily", interval: 1 } });
      await start();
      await syncDue();
      const [{ id }] = await visible();

      await updateTask(task.id, user.userId, { title: "Doctor", dueTime: null, recurrenceRule: null });
      await syncDue();
      expect(await visible()).toEqual([{
        id, status: "confirmed", summary: "Doctor", start: { date: day(1) }, end: { date: day(2) },
      }]);

      await updateTask(task.id, user.userId, { dueTime: "10:00", dueTimezone: "Europe/Lisbon" });
      await syncDue();
      expect((await visible())[0]).toMatchObject({
        id, start: { dateTime: `${day(1)}T10:00:00`, timeZone: "Europe/Lisbon" },
      });
    });

    it("sends nothing for an edit that was undone before it left", async () => {
      const task = await add("Dentist");
      await start();
      await syncDue();
      const sent = google.eventWriteTimes.length;

      await updateTask(task.id, user.userId, { title: "Doctor" });
      await updateTask(task.id, user.userId, { title: "Dentist" });
      await syncDue();

      expect(google.eventWriteTimes).toHaveLength(sent);
      expect((await state()).waiting).toBe(0);
    });

    it("keeps a completed occurrence as one event and starts a new series", async () => {
      const task = await add("Water plants", { recurrenceRule: { type: "daily", interval: 1 } });
      await start();
      await syncDue();

      await completeTask(task.id, user.userId);
      await syncDue();

      const events = (await visible()).sort((a, b) => a.start.date!.localeCompare(b.start.date!));
      expect(events.map(({ start: { date }, recurrence }) => [date, recurrence])).toEqual([
        [day(1), undefined],
        [day(2), ["RRULE:FREQ=DAILY;INTERVAL=1"]],
      ]);
    });
  });

  describe("what leaves Google", () => {
    it("removes the event of a deleted item and forgets it", async () => {
      const task = await add("Dentist");
      await start();
      await syncDue();

      await deleteTask(task.id, user.userId);
      await syncDue();

      expect(await titles()).toEqual([]);
      const { rows } = await pool.query("SELECT 1 FROM google_calendar_links WHERE task_id = $1", [task.id]);
      expect(rows).toEqual([]);
    });

    it("removes the event when the date is cleared and makes a new one when it returns", async () => {
      const task = await add("Dentist");
      await start();
      await syncDue();
      const [{ id }] = await visible();

      await updateTask(task.id, user.userId, { dueDate: null });
      await syncDue();
      expect(await titles()).toEqual([]);

      await updateTask(task.id, user.userId, { dueDate: day(3) });
      await syncDue();
      const [returned] = await visible();
      expect(returned.start).toEqual({ date: day(3) });
      expect(returned.id).not.toBe(id);
    });

    it("asks nothing of Google when an item without an event is edited", async () => {
      const task = await add("Dentist");
      await start();
      await syncDue();
      await updateTask(task.id, user.userId, { dueDate: null });
      await syncDue();
      const calls = google.calls.length;

      await updateTask(task.id, user.userId, { title: "Doctor" });
      await add("undated", { dueDate: null });
      await syncDue();

      expect(google.calls).toHaveLength(calls);
      expect((await state()).waiting).toBe(0);
    });

    it("removes the events of a type that is turned off, and sends them again when it is back on", async () => {
      await add("event");
      await add("task", { type: "task" });
      await start();
      await syncDue();

      await updateChoices(user.userId, { syncEvents: false });
      await syncDue();
      expect(await titles()).toEqual(["task"]);

      await updateChoices(user.userId, { syncEvents: true });
      await syncDue();
      expect(await titles()).toEqual(["event", "task"]);
    });

    it("removes the event of an item that moves to someone else's collection", async () => {
      const task = await add("Handed over");
      await start();
      await syncDue();

      await pool.query("UPDATE tasks SET collection_id = $1 WHERE id = $2", [stranger.collectionId, task.id]);
      await syncDue();

      expect(await titles()).toEqual([]);
    });
  });

  describe("interruptions", () => {
    async function addMany(count: number): Promise<void> {
      await pool.query(
        `INSERT INTO tasks (user_id, collection_id, title, type, due_date)
         SELECT $1, $2, 'item ' || n, 'event', CURRENT_DATE + n % 30 FROM generate_series(1, $3::int) n`,
        [user.userId, user.collectionId, count],
      );
    }

    it("sends each item once with two workers at the same time", async () => {
      await addMany(20);
      await start();
      google.afterEventWrite(() => {});
      await Promise.all([syncDue(), syncDue()]);

      expect(await visible()).toHaveLength(20);
      expect(google.eventWriteTimes).toHaveLength(20);
    });

    it("leaves exactly 200 events when the API dies in the middle of 200 items", { timeout: 30_000 }, async () => {
      await addMany(200);
      await start();
      const answer = gate();
      const reached = gate();
      google.afterEventWrite(({ count }) => {
        if (count !== 100) return;
        reached.open();
        return answer.opened;
      });
      const dead = syncDue();
      await reached.opened;

      // Until its lease ends, nobody can tell a dead worker from a slow one.
      await syncDue();
      expect(await visible()).toHaveLength(100);

      await change("lease_until = NOW() - INTERVAL '1 second'");
      await syncDue();
      expect(await visible()).toHaveLength(200);
      expect((await state()).waiting).toBe(0);

      answer.open();
      await dead;
      expect(new Set(await titles()).size).toBe(200);
      expect(await visible()).toHaveLength(200);
    });

    it("stops once another worker has its lease", async () => {
      await addMany(5);
      await start();
      google.afterEventWrite(async ({ count }) => {
        if (count === 2) await change("lease_until = NOW() + INTERVAL '1 hour'");
      });
      await syncDue();

      expect(google.eventWriteTimes).toHaveLength(2);
      expect((await connection()).lease_until.getTime()).toBeGreaterThan(Date.now() + 50 * 60_000);
    });

    it("updates the event whose creation Google never confirmed", async () => {
      const task = await add("Dentist");
      await start();
      google.afterEventWrite(() => "lost");
      await syncDue();
      expect((await state()).waiting).toBe(1);

      google.recover();
      await updateTask(task.id, user.userId, { title: "Doctor" });
      await retryNow(user.userId);
      await syncDue();
      expect(await titles()).toEqual(["Doctor"]);
    });

    it("removes that event when the item is deleted before the retry", async () => {
      const task = await add("Dentist");
      await start();
      google.afterEventWrite(() => "lost");
      await syncDue();
      expect(await titles()).toEqual(["Dentist"]);

      google.recover();
      await deleteTask(task.id, user.userId);
      await retryNow(user.userId);
      await syncDue();
      expect(await titles()).toEqual([]);
    });

    it("takes a new id when that event was deleted for good before the retry", async () => {
      const task = await add("Dentist");
      await start();
      google.afterEventWrite(() => "lost");
      await syncDue();
      google.recover();
      google.events.options.canReviveDeleted = false;
      google.events.remove((await connection()).calendar_id, `${task.id.replaceAll("-", "")}0`);

      await retryNow(user.userId);
      await syncDue();
      expect((await visible()).map(({ id, summary }) => [id, summary])).toEqual([[`${task.id.replaceAll("-", "")}1`, "Dentist"]]);
    });

    it("sends an edit made while the item was on its way", async () => {
      const task = await add("Dentist");
      await start();
      google.afterEventWrite(async ({ count }) => {
        if (count === 1) await updateTask(task.id, user.userId, { title: "Doctor" });
      });
      await syncDue();

      expect(await titles()).toEqual(["Doctor"]);
      expect((await state()).waiting).toBe(0);
    });

    it("stops when the user disconnects in the middle", async () => {
      await addMany(5);
      await start();
      google.afterEventWrite(async ({ count }) => {
        if (count === 2) await disconnect(user.userId, false);
      });
      await syncDue();

      expect(google.eventWriteTimes).toHaveLength(2);
      const { rows } = await pool.query("SELECT 1 FROM google_calendar_queue WHERE connection_id = $1", [connectionId]);
      expect(rows).toEqual([]);
    });
  });

  describe("when Google does not cooperate", () => {
    it("keeps the changes while Google is unreachable, waiting longer each time", async () => {
      const task = await add("Dentist");
      await start();
      google.fail("events", "down");
      await syncDue();
      expect(await minutesToRetry()).toBe(1);

      await updateTask(task.id, user.userId, { title: "Doctor" });
      await syncDue();
      expect(await minutesToRetry()).toBe(1);

      await change("retry_at = NOW()");
      await syncDue();
      expect(await minutesToRetry()).toBe(2);
      await change("retry_at = NOW(), failures = 50");
      await syncDue();
      expect(await minutesToRetry()).toBe(60);
      expect(await state()).toMatchObject({ status: "active", waiting: 1 });

      google.recover();
      await change("retry_at = NOW()");
      await syncDue();
      expect(await titles()).toEqual(["Doctor"]);
      expect(await connection()).toMatchObject({ failures: 0, retry_at: null });
    });

    it("counts as waiting only what will reach Google", async () => {
      const task = await add("Dentist");
      await start();
      await syncDue();
      google.fail("events", "down");
      await add("Doctor");
      await syncDue();

      await add("undated", { dueDate: null });
      await add("note", { type: "note" });
      await deleteTask(task.id, user.userId);
      expect((await state()).waiting).toBe(2);
    });

    it.each([401, 403, 429, 500] as const)("waits, without blaming the item, after a %i", async (status) => {
      await add("Dentist");
      await start();
      google.fail("events", status);
      await syncDue();

      expect(await minutesToRetry()).toBe(1);
      expect(await state()).toMatchObject({ status: "active", waiting: 1, failedCount: 0 });
    });

    it("asks for a reconnect when Google refuses the token, and keeps the changes", async () => {
      await add("Dentist");
      await start();
      google.forgetGrants();
      await syncDue();
      expect(await state()).toMatchObject({ status: "needs_reconnect", waiting: 1 });
      expect(await titles()).toEqual([]);
    });

    it("only waits when the token was encrypted with an unknown key", async () => {
      await add("Dentist");
      await start();
      const foreign = encryptToken(Buffer.alloc(32, 1), "1//old", connectionId);
      await pool.query("UPDATE google_calendar_connections SET refresh_token_enc = $1 WHERE id = $2", [foreign, connectionId]);
      await syncDue();

      expect(await connection()).toMatchObject({ status: "active", refresh_token_enc: foreign });
      expect(await minutesToRetry()).toBe(1);
    });

    it.each(["a new item", "an edit"])("reports a calendar that was deleted in Google, noticed by %s", async (noticedBy) => {
      const task = await add("Dentist");
      await start();
      await syncDue();
      google.calendars.delete((await connection()).calendar_id);

      if (noticedBy === "an edit") await updateTask(task.id, user.userId, { title: "Doctor" });
      else await add("Another");
      await syncDue();

      expect(await state()).toMatchObject({ status: "calendar_missing", waiting: 1 });
    });

    it("sets an item that Google refuses aside after 8 attempts, and sends the others", async () => {
      const refused = await add("Refused");
      await add("Accepted");
      await start();
      google.events.refusedTitles.add("Refused");
      const makeDue = () => pool.query(
        "UPDATE google_calendar_queue SET next_attempt_at = NOW() WHERE connection_id = $1 AND next_attempt_at < 'infinity'",
        [connectionId],
      );

      google.afterEventWrite(() => {});
      for (let run = 0; run < 12; run++) {
        await syncDue();
        await makeDue();
      }
      expect(await titles()).toEqual(["Accepted"]);
      expect(google.eventWriteTimes).toHaveLength(9);
      expect(await state()).toMatchObject({
        status: "active", waiting: 0, failedCount: 1, failedItems: [{ taskId: refused.id, title: "Refused" }],
      });

      await updateTask(refused.id, user.userId, { title: "Fixed" });
      await syncDue();
      expect(await titles()).toEqual(["Accepted", "Fixed"]);
      expect(await state()).toMatchObject({ failedCount: 0, failedItems: [] });
    });

    it.each([
      ["under its id", true],
      ["under a new id when Google does not take the old one", false],
    ])("brings back an edited item whose event was deleted in Google, %s", async (_case, canReviveDeleted) => {
      const task = await add("Dentist");
      await start();
      await syncDue();
      const [{ id }] = await visible();
      google.events.options.canReviveDeleted = canReviveDeleted;
      google.events.remove((await connection()).calendar_id, id);

      await updateTask(task.id, user.userId, { title: "Doctor" });
      await syncDue();

      const events = await visible();
      expect(events.map(({ summary }) => summary)).toEqual(["Doctor"]);
      expect(events[0].id === id).toBe(canReviveDeleted);
    });
  });

  describe("running", () => {
    it("sends at most 5 writes a second and tells the user's tabs at most once a second", async () => {
      for (const title of ["a", "b", "c", "d", "e", "f", "g"]) await add(title);
      await start();
      google.afterEventWrite(() => {});
      const published: { at: number; state: CalendarState }[] = [];
      await redisSubClient.subscribe("sync", (message) => {
        const event = JSON.parse(message) as SyncEvent;
        if (event.userId !== user.userId || event.entityType !== "calendar_connection") return;
        published.push({ at: Date.parse(event.emittedAt), state: event.payload as CalendarState });
      });
      const startedAt = Date.now();
      pace.isReal = true;
      await syncDue();

      const times = google.eventWriteTimes;
      expect(times).toHaveLength(7);
      expect(times[6] - times[0]).toBeGreaterThanOrEqual(1_150);

      const current = await getCalendarState(user.userId);
      await vi.waitFor(() => expect(published.at(-1)?.state).toEqual(current));
      await redisSubClient.unsubscribe("sync");
      expect(current.connection).toMatchObject({ waiting: 0, lastSyncedAt: expect.any(String) });
      const progress = published.slice(0, -1);
      expect(progress[0].state.connection!.waiting).toBeGreaterThan(0);
      progress.forEach(({ at }, index) => expect(at - (progress[index - 1]?.at ?? startedAt)).toBeGreaterThanOrEqual(990));
    });

    it("skips a disabled user", async () => {
      await add("Dentist");
      await start();
      await pool.query("UPDATE users SET disabled_at = NOW() WHERE id = $1", [user.userId]);
      await syncDue();
      expect(await titles()).toEqual([]);

      await pool.query("UPDATE users SET disabled_at = NULL WHERE id = $1", [user.userId]);
      await syncDue();
      expect(await titles()).toEqual(["Dentist"]);
    });

    it("clears queue rows whose connection no longer exists", async () => {
      await add("Dentist");
      await start();
      await pool.query("DELETE FROM google_calendar_connections WHERE id = $1", [connectionId]);
      await syncDue();
      const { rows } = await pool.query("SELECT 1 FROM google_calendar_queue WHERE connection_id = $1", [connectionId]);
      expect(rows).toEqual([]);
    });

    it("runs every 5 seconds and, when stopped, finishes the item it is sending and lets go", async () => {
      await add("first");
      await add("second");
      await start();
      const answer = gate();
      const reached = gate();
      google.afterEventWrite(() => {
        reached.open();
        return answer.opened;
      });

      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      const stop = startCalendarWorker();
      vi.advanceTimersByTime(4_999);
      expect(google.eventWriteTimes).toHaveLength(0);
      vi.advanceTimersByTime(1);
      vi.useRealTimers();
      await reached.opened;

      const stopped = stop();
      answer.open();
      await stopped;
      expect(await visible()).toHaveLength(1);
      expect(await connection()).toMatchObject({ lease_until: null, last_synced_at: null });

      await syncDue();
      expect(await titles()).toEqual(["first", "second"]);
    });
  });
});
