import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { buildMcpServer } from "../server.js";
import type { ApiTokenScope } from "../../types/apiToken.js";

let userId: string;
let parentId: string;
const clients: Client[] = [];

async function connect(scopes: ApiTokenScope[] = ["read", "write"]) {
  const server = buildMcpServer({ userId, scopes, now: () => new Date("2026-12-09T12:00:00Z") });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "collection-agent", version: "1.0.0" });
  await Promise.all([server.connect(b), client.connect(a)]);
  clients.push(client);
  return client;
}

async function call(client: Client, args: Record<string, unknown>) {
  const result = await client.callTool({ name: "create_collection", arguments: args }) as CallToolResult;
  return { isError: result.isError === true, text: result.content.map((c) => c.type === "text" ? c.text : "").join("\n") };
}

describe("MCP collection creation with real PostgreSQL and Redis", () => {
  beforeAll(connectRedis);
  afterAll(async () => {
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });
  beforeEach(async () => {
    userId = randomUUID();
    parentId = randomUUID();
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ($1, $2, 'x')", [userId, `${userId}@example.com`]);
    await pool.query("INSERT INTO preferences (user_id) VALUES ($1)", [userId]);
    await pool.query("INSERT INTO collections (id, user_id, name, color) VALUES ($1, $2, 'projects', '#c9483b')", [parentId, userId]);
  });
  afterEach(async () => {
    await Promise.all(clients.splice(0).map((client) => client.close()));
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
  });

  it("hides and refuses creation for read-only callers", async () => {
    const client = await connect(["read"]);
    expect((await client.listTools()).tools.map((t) => t.name)).not.toContain("create_collection");
    expect((await call(client, { name: "cloud" })).isError).toBe(true);
    expect((await pool.query("SELECT id FROM collections WHERE user_id = $1", [userId])).rowCount).toBe(1);
  });

  it("creates a nested Kanban collection and preserves other preferences", async () => {
    const client = await connect();
    await pool.query("UPDATE preferences SET board_view_modes = $2 WHERE user_id = $1", [
      userId, { [parentId]: { layout: "list", style: "notebook" } },
    ]);
    const listener = redisClient.duplicate();
    await listener.connect();
    const events: string[] = [];
    await listener.subscribe("sync", (message) => events.push(message));
    try {
      const result = await call(client, { name: "cloud", parent: "projects", color: "#123456", view: "kanban" });
      expect(result.isError).toBe(false);
      const { rows: [collection] } = await pool.query("SELECT * FROM collections WHERE user_id = $1 AND name = 'cloud'", [userId]);
      expect(collection).toMatchObject({ parent_id: parentId, color: "#123456" });
      expect(result.text).toContain(`id:${collection.id}`);
      const listing = await client.callTool({ name: "list_collections" }) as CallToolResult;
      expect(JSON.stringify(listing.content)).toContain(`cloud (inside projects) · id:${collection.id}`);
      const { rows: [preferences] } = await pool.query("SELECT board_view_modes FROM preferences WHERE user_id = $1", [userId]);
      expect(preferences.board_view_modes).toEqual({
        [parentId]: { layout: "list", style: "notebook" },
        [collection.id]: { layout: "columns", style: "cards", groupBy: "status" },
      });
      expect((await pool.query("SELECT after_data FROM activity_events WHERE entity_id = $1", [collection.id])).rows)
        .toEqual([{ after_data: expect.objectContaining({ name: "cloud", parentId, view: "kanban" }) }]);
      await expect.poll(() => events.some((event) => event.includes(collection.id))).toBe(true);
      await expect.poll(() => events.some((event) => {
        const parsed = JSON.parse(event);
        return parsed.userId === userId && parsed.entityType === "preferences";
      })).toBe(true);
    } finally {
      await listener.quit();
    }
  });

  it("creates root and nested collections without requiring a view or color", async () => {
    const client = await connect();
    expect((await call(client, { name: "cloud" })).isError).toBe(false);
    expect((await call(client, { name: "cloud", parent: parentId })).isError).toBe(false);
    expect((await call(client, { name: "CLOUD", parent: parentId })).isError).toBe(true);
    const { rows } = await pool.query("SELECT parent_id FROM collections WHERE user_id = $1 AND name = 'cloud'", [userId]);
    expect(rows).toEqual(expect.arrayContaining([{ parent_id: null }, { parent_id: parentId }]));
    expect((await pool.query("SELECT board_view_modes FROM preferences WHERE user_id = $1", [userId])).rows[0].board_view_modes).toEqual({});
  });

  it("stores an explicit list view", async () => {
    const client = await connect();
    expect((await call(client, { name: "notes", view: "list" })).isError).toBe(false);
    const { rows: [collection] } = await pool.query("SELECT id FROM collections WHERE user_id = $1 AND name = 'notes'", [userId]);
    const { rows: [preferences] } = await pool.query("SELECT board_view_modes FROM preferences WHERE user_id = $1", [userId]);
    expect(preferences.board_view_modes[collection.id]).toEqual({ layout: "list", style: "notebook", groupBy: "status" });
  });

  it("rejects unknown, foreign and ambiguous parents without writing", async () => {
    const client = await connect();
    for (const parent of ["missing", randomUUID()]) {
      expect((await call(client, { name: "cloud", parent })).isError).toBe(true);
    }
    const foreignUser = randomUUID();
    const foreignParent = randomUUID();
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ($1, $2, 'x')", [foreignUser, `${foreignUser}@example.com`]);
    try {
      await pool.query("INSERT INTO collections (id, user_id, name, color) VALUES ($1, $2, 'foreign', '#c9483b')", [
        foreignParent, foreignUser,
      ]);
      expect((await call(client, { name: "cloud", parent: foreignParent })).isError).toBe(true);
      await pool.query("INSERT INTO collaborators (collection_id, user_id) VALUES ($1, $2)", [foreignParent, userId]);
      expect((await call(client, { name: "cloud", parent: foreignParent })).isError).toBe(true);
    } finally {
      await pool.query("DELETE FROM users WHERE id = $1", [foreignUser]);
    }
    await pool.query("INSERT INTO collections (id, user_id, parent_id, name, color) VALUES ($1, $2, $3, 'projects', '#c9483b')", [
      randomUUID(), userId, parentId,
    ]);
    expect((await call(client, { name: "cloud", parent: "projects" })).text).toContain("More than one collection");
    expect((await pool.query("SELECT id FROM collections WHERE user_id = $1 AND name = 'cloud'", [userId])).rowCount).toBe(0);
  });

  it("enforces the depth cap and validates tool arguments", async () => {
    const client = await connect();
    let parent = parentId;
    for (let i = 0; i < 3; i++) {
      const id = randomUUID();
      await pool.query("INSERT INTO collections (id, user_id, parent_id, name, color) VALUES ($1, $2, $3, $4, '#c9483b')", [
        id, userId, parent, `level-${i}`,
      ]);
      parent = id;
    }
    expect((await call(client, { name: "cloud", parent })).text).toContain("MAX_DEPTH_EXCEEDED");
    for (const args of [{ name: "" }, { name: " " }, { name: "x".repeat(121) }, { name: "x", color: "invalid" }, { name: "x", view: "bogus" }]) {
      expect((await call(client, args)).isError).toBe(true);
    }
  });

  it("rolls back creation when initial view preferences cannot be saved", async () => {
    const client = await connect();
    await pool.query("DELETE FROM preferences WHERE user_id = $1", [userId]);
    expect((await call(client, { name: "cloud", view: "kanban" })).isError).toBe(true);
    expect((await pool.query("SELECT id FROM collections WHERE user_id = $1 AND name = 'cloud'", [userId])).rowCount).toBe(0);
    expect((await pool.query("SELECT id FROM activity_events WHERE user_id = $1", [userId])).rowCount).toBe(0);
  });
});
