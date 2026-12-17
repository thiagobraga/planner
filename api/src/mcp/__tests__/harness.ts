import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { buildMcpServer } from "../server.js";
import type { ApiTokenScope } from "../../types/apiToken.js";

/** A fresh user per test against real PostgreSQL and Redis, with MCP clients bound to it. */
export function mcpHarness() {
  const state = { userId: "" };
  const clients: Client[] = [];
  const users: string[] = [];

  async function addUser() {
    const id = randomUUID();
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ($1, $2, 'x')", [id, `${id}@example.com`]);
    await pool.query("INSERT INTO preferences (user_id) VALUES ($1)", [id]);
    users.push(id);
    return id;
  }

  async function connect(scopes: ApiTokenScope[] = ["read", "write"], userId = state.userId) {
    const server = buildMcpServer({ userId, scopes, now: () => new Date("2026-12-09T12:00:00Z") });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test-agent", version: "1.0.0" });
    await Promise.all([server.connect(b), client.connect(a)]);
    clients.push(client);
    return client;
  }

  async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name, arguments: args }) as CallToolResult;
    return { isError: result.isError === true, text: result.content.map((c) => (c.type === "text" ? c.text : "")).join("\n") };
  }

  /** A successful call's text; a tool error fails the test with its message. */
  async function ok(client: Client, name: string, args: Record<string, unknown> = {}) {
    const result = await call(client, name, args);
    if (result.isError) throw new Error(`${name} failed: ${result.text}`);
    return result.text;
  }

  const idIn = (text: string) => /id:([0-9a-f-]{36})/.exec(text)![1]!;

  beforeAll(connectRedis);
  afterAll(async () => {
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });
  beforeEach(async () => {
    state.userId = await addUser();
  });
  afterEach(async () => {
    await Promise.all(clients.splice(0).map((client) => client.close()));
    await pool.query("DELETE FROM users WHERE id = ANY($1)", [users.splice(0)]);
  });

  return { state, addUser, connect, call, ok, idIn };
}
