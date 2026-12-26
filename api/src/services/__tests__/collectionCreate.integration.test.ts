import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { createCollection } from "../collectionService.js";
import type { CreateCollectionInput } from "../../types/collections.js";

let userId: string;
const color = "#c9483b";

describe("createCollection with real PostgreSQL and Redis", () => {
  beforeAll(connectRedis);
  afterAll(async () => {
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });
  beforeEach(async () => {
    userId = randomUUID();
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ($1, $2, 'x')", [userId, `${userId}@example.com`]);
    await pool.query("INSERT INTO preferences (user_id) VALUES ($1)", [userId]);
  });
  afterEach(async () => {
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
  });

  it("rejects an unknown view without writing", async () => {
    const input = { name: "x", color, view: "banana" } as unknown as CreateCollectionInput;
    await expect(createCollection(userId, input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect((await pool.query("SELECT 1 FROM collections WHERE user_id = $1", [userId])).rowCount).toBe(0);
  });

  it("rejects the Inbox as a parent", async () => {
    const inboxId = randomUUID();
    await pool.query("INSERT INTO collections (id, user_id, name, color, is_inbox) VALUES ($1, $2, 'Inbox', $3, true)", [inboxId, userId, color]);
    await expect(createCollection(userId, { name: "sub", color, parentId: inboxId })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("refuses a view past the 200 saved modes", async () => {
    const modes = Object.fromEntries(Array.from({ length: 200 }, () => [randomUUID(), { layout: "list", style: "notebook", groupBy: "status" }]));
    await pool.query("UPDATE preferences SET board_view_modes = $2 WHERE user_id = $1", [userId, modes]);
    await expect(createCollection(userId, { name: "x", color, view: "kanban" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect((await pool.query("SELECT 1 FROM collections WHERE user_id = $1", [userId])).rowCount).toBe(0);
  });

  it("returns a validation error for a concurrent duplicate name", async () => {
    const results = await Promise.allSettled([
      createCollection(userId, { name: "cloud", color }),
      createCollection(userId, { name: "cloud", color }),
    ]);
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(failed.length).toBeLessThanOrEqual(1);
    for (const f of failed) expect(f.reason).toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it.each([
    ["en", ["Backlog", "Todo", "Doing", "Completed"]],
    ["pt-BR", ["Backlog", "A fazer", "Fazendo", "Concluído"]],
  ])("creates the statuses in the language of a %s user, the last one for completion", async (locale, names) => {
    await pool.query("UPDATE preferences SET locale = $2 WHERE user_id = $1", [userId, locale]);
    const { id } = await createCollection(userId, { name: "Roadmap", color });
    const { rows } = await pool.query(
      `SELECT s.name, s.id = c.completion_status_id AS completes
       FROM task_statuses s JOIN collections c ON c.id = s.collection_id
       WHERE c.id = $1 ORDER BY s.order_value`,
      [id],
    );
    expect(rows).toEqual(names.map((name, i) => ({ name, completes: i === 3 })));
  });

  it("records an activity row titled with the collection name", async () => {
    const created = await createCollection(userId, { name: "Roadmap", color });
    const row = await pool.query("SELECT after_data FROM activity_events WHERE entity_id = $1 AND event_type = 'collection_created'", [created.id]);
    expect(row.rows[0].after_data.title).toBe("Roadmap");
  });
});
