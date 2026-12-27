import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll } from "vitest";
import request from "supertest";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { createSession, buildCookieName } from "../../services/sessionService.js";
import { createPersonalToken, revokePersonalToken } from "../../services/apiTokenService.js";
import app from "../../index.js";
import { createUser, csrfHeaders } from "./testUtils.js";

const API = "/api/v1";

let userId: string;
let otherUserId: string;
let sessionCookie: string;

async function token(name: string, forUser = userId): Promise<{ id: string; auth: string }> {
  const { token: created, rawToken } = await createPersonalToken(forUser, { name, scopes: ["read", "write"], expiresInDays: 30 });
  return { id: created.id, auth: `Bearer ${rawToken}` };
}

async function createTaskWith(auth: string, title: string): Promise<string> {
  const res = await request(app).post(`${API}/tasks`).set("Authorization", auth).send({ title });
  expect(res.status).toBe(201);
  return res.body.id;
}

describe("activity attribution through the real app (real PostgreSQL + Redis)", () => {
  beforeAll(async () => {
    await connectRedis();
  });

  afterAll(async () => {
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });

  beforeEach(async () => {
    userId = (await createUser("activity")).id;
    otherUserId = (await createUser("activity")).id;
    sessionCookie = `${buildCookieName()}=${await createSession(userId)}`;
  });

  afterEach(async () => {
    await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[userId, otherUserId]]);
  });

  it("records the token and its name on everything a token does", async () => {
    const agent = await token("Claude Desktop");
    const taskId = await createTaskWith(agent.auth, "Agent task");
    await request(app).patch(`${API}/tasks/${taskId}`).set("Authorization", agent.auth).send({ title: "Agent task v2", priority: 1 });
    await request(app).post(`${API}/tasks/${taskId}/complete`).set("Authorization", agent.auth).send({});
    await request(app).delete(`${API}/tasks/${taskId}`).set("Authorization", agent.auth).send({});

    const rows = await pool.query(
      `SELECT event_type, actor_type, api_token_id, actor_label, after_data
       FROM activity_events WHERE entity_id = $1 ORDER BY created_at`,
      [taskId],
    );

    expect(rows.rows.map((r) => r.event_type)).toEqual(["task_created", "task_updated", "task_completed", "task_deleted"]);
    for (const row of rows.rows) {
      expect(row).toMatchObject({ actor_type: "token", api_token_id: agent.id, actor_label: "Claude Desktop" });
    }
    expect(rows.rows[1].after_data).toEqual({ title: "Agent task v2", fields: ["title", "priority"] });
  });

  it("records browser changes as session activity", async () => {
    const res = await request(app)
      .post(`${API}/tasks`)
      .set(await csrfHeaders(app, sessionCookie))
      .send({ title: "Typed in the app" });

    const row = await pool.query("SELECT actor_type, api_token_id, actor_label FROM activity_events WHERE entity_id = $1", [res.body.id]);
    expect(row.rows).toEqual([{ actor_type: "session", api_token_id: null, actor_label: null }]);
  });

  it("filters by token and by any-token source, with titles and the label kept after revocation", async () => {
    const desktop = await token("Claude Desktop");
    const cursor = await token("Cursor");
    await createTaskWith(desktop.auth, "From desktop");
    await createTaskWith(cursor.auth, "From cursor");
    await revokePersonalToken(userId, desktop.id);

    const byToken = await request(app).get(`${API}/activity?token_id=${desktop.id}`).set("Cookie", sessionCookie);
    expect(byToken.status).toBe(200);
    expect(byToken.body.events).toHaveLength(1);
    expect(byToken.body.events[0]).toMatchObject({
      eventType: "task_created",
      title: "From desktop",
      actor: { type: "token", tokenId: desktop.id, label: "Claude Desktop" },
    });

    const agents = await request(app).get(`${API}/activity?source=token`).set("Cookie", sessionCookie);
    expect(agents.body.events.map((e: { title: string }) => e.title)).toEqual(["From cursor", "From desktop"]);
  });

  it("falls back to the live task title for older events without a snapshot", async () => {
    const agent = await token("Agent");
    const taskId = await createTaskWith(agent.auth, "Original");
    await pool.query("UPDATE activity_events SET after_data = NULL WHERE entity_id = $1", [taskId]);
    await pool.query("UPDATE tasks SET title = 'Renamed' WHERE id = $1", [taskId]);

    const res = await request(app).get(`${API}/activity?token_id=${agent.id}`).set("Cookie", sessionCookie);

    expect(res.body.events[0].title).toBe("Renamed");
  });

  it("does not reveal the live title of a task the caller can no longer see", async () => {
    const agent = await token("Agent");
    const taskId = await createTaskWith(agent.auth, "Original");
    await pool.query("UPDATE activity_events SET after_data = NULL WHERE entity_id = $1", [taskId]);
    // The task now belongs to someone else (e.g. moved out of a shared collection).
    const otherInbox = await pool.query("SELECT id FROM collections WHERE user_id = $1", [otherUserId]);
    await pool.query("UPDATE tasks SET user_id = $1, collection_id = $2, title = 'Secret' WHERE id = $3", [
      otherUserId,
      otherInbox.rows[0].id,
      taskId,
    ]);

    const res = await request(app).get(`${API}/activity?token_id=${agent.id}`).set("Cookie", sessionCookie);

    expect(res.body.events[0].title).toBeNull();
  });

  it("lists only the caller's own browser changes with source=self", async () => {
    const agent = await token("Agent");
    await createTaskWith(agent.auth, "By the agent");
    const shared = await pool.query("INSERT INTO collections (user_id, name, color) VALUES ($1, 'Shared', '#bababa') RETURNING id", [userId]);
    await pool.query("UPDATE users SET display_name = 'Ana' WHERE id = $1", [otherUserId]);
    await pool.query("INSERT INTO collaborators (collection_id, user_id) VALUES ($1, $2)", [shared.rows[0].id, otherUserId]);
    await request(app)
      .post(`${API}/tasks`)
      .set(await csrfHeaders(app, `${buildCookieName()}=${await createSession(otherUserId)}`))
      .send({ title: "By Ana", collectionId: shared.rows[0].id });
    await request(app).post(`${API}/tasks`).set(await csrfHeaders(app, sessionCookie)).send({ title: "By me" });

    const mine = await request(app).get(`${API}/activity?source=self`).set("Cookie", sessionCookie);
    const all = await request(app).get(`${API}/activity`).set("Cookie", sessionCookie);

    expect(mine.body.events.map((e: { title: string }) => e.title)).toEqual(["By me"]);
    expect(all.body.events.map((e: { title: string; userName: string | null }) => [e.title, e.userName])).toEqual([
      ["By me", null],
      ["By Ana", "Ana"],
      ["By the agent", null],
    ]);
  });

  it("returns every event once across pages when many share one timestamp", async () => {
    await pool.query(
      `INSERT INTO activity_events (user_id, entity_type, entity_id, event_type, after_data, created_at)
       SELECT $1, 'task', uuid_generate_v4(), 'task_created', jsonb_build_object('title', n::text),
              TIMESTAMPTZ '2026-01-01 10:00:00Z' + (n / 40) * INTERVAL '1 microsecond'
       FROM generate_series(1, 120) n`,
      [userId],
    );

    const titles: string[] = [];
    let cursor: string | null = null;
    do {
      const qs: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
      const page = await request(app).get(`${API}/activity?source=self${qs}`).set("Cookie", sessionCookie);
      expect(page.status).toBe(200);
      titles.push(...page.body.events.map((e: { title: string }) => e.title));
      cursor = page.body.nextCursor;
    } while (cursor);

    expect(titles).toHaveLength(120);
    expect(new Set(titles).size).toBe(120);
  });

  it("refuses a malformed cursor", async () => {
    const res = await request(app).get(`${API}/activity?cursor=yesterday`).set("Cookie", sessionCookie);

    expect(res.status).toBe(400);
  });

  it("keeps the title of a completed and reopened task after it is deleted", async () => {
    const headers = await csrfHeaders(app, sessionCookie);
    const created = await request(app).post(`${API}/tasks`).set(headers).send({ title: "Buy milk" });
    await request(app).post(`${API}/tasks/${created.body.id}/complete`).set(headers).send({});
    await request(app).post(`${API}/tasks/${created.body.id}/reopen`).set(headers).send({});
    await request(app).delete(`${API}/tasks/${created.body.id}`).set(headers).send({});

    const res = await request(app).get(`${API}/activity?source=self`).set("Cookie", sessionCookie);

    expect(res.body.events.map((e: { eventType: string; title: string }) => [e.eventType, e.title])).toEqual([
      ["task_deleted", "Buy milk"],
      ["task_reopened", "Buy milk"],
      ["task_completed", "Buy milk"],
      ["task_created", "Buy milk"],
    ]);
  });

  it("records a bulk reschedule for each task it moved", async () => {
    const headers = await csrfHeaders(app, sessionCookie);
    const moved = await request(app).post(`${API}/tasks`).set(headers).send({ title: "Moved", dueDate: "2026-01-05" });
    const same = await request(app).post(`${API}/tasks`).set(headers).send({ title: "Same day", dueDate: "2026-01-06" });

    const res = await request(app).post(`${API}/tasks/reorganize`).set(headers).send({
      moves: [moved, same].map((task) => ({ taskId: task.body.id, dueDate: "2026-01-06" })),
    });

    expect(res.body).toEqual({ updated: 1 });
    const updates = await pool.query(
      "SELECT entity_id, after_data FROM activity_events WHERE user_id = $1 AND event_type = 'task_updated'",
      [userId],
    );
    expect(updates.rows).toEqual([{ entity_id: moved.body.id, after_data: { title: "Moved", fields: ["dueDate"] } }]);
  });

  it("refuses another user's token id and malformed ids", async () => {
    const foreign = await token("Theirs", otherUserId);

    const notMine = await request(app).get(`${API}/activity?token_id=${foreign.id}`).set("Cookie", sessionCookie);
    const malformed = await request(app).get(`${API}/activity?token_id=nope`).set("Cookie", sessionCookie);

    expect(notMine.status).toBe(404);
    expect(malformed.status).toBe(400);
  });
});
