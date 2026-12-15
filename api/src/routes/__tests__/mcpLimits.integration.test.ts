import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from "vitest";
import request from "supertest";
import crypto from "node:crypto";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { createPersonalToken } from "../../services/apiTokenService.js";

// Above the 100 per minute the rest of the API allows per IP, small enough to exhaust here.
vi.hoisted(() => {
  process.env.MCP_RATE_LIMIT_PER_MINUTE = "120";
  process.env.DISABLE_RATE_LIMITS_IN_DEV = "false";
});
const { default: app } = await import("../../index.js");

const MCP = "/api/v1/mcp";
let userId: string;

const rpc = (method: string, params: object = {}) => ({ jsonrpc: "2.0", id: 1, method, params });

async function bearer(): Promise<string> {
  const { rawToken } = await createPersonalToken(userId, { name: "mcp", scopes: ["read", "write"], expiresInDays: 30 });
  return `Bearer ${rawToken}`;
}

const post = (auth: string, body: object) =>
  request(app).post(MCP).set("Authorization", auth).set("Accept", "application/json, text/event-stream").send(body);

describe("MCP request limits", () => {
  beforeAll(connectRedis);
  afterAll(async () => {
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });
  beforeEach(async () => {
    userId = crypto.randomUUID();
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ($1, $2, 'x')", [userId, `limits-${userId}@example.com`]);
    await pool.query("INSERT INTO collections (user_id, name, color, is_inbox) VALUES ($1, 'Inbox', '#bababa', true)", [userId]);
  });
  afterEach(async () => {
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
  });

  it("accepts a plan far larger than the 100 KB the rest of the API allows", async () => {
    const plan = `# Big plan\n\n${"A line of planning prose that fills the file.\n".repeat(4000)}`;
    expect(plan.length).toBeGreaterThan(150_000);

    const res = await post(await bearer(), rpc("tools/call", {
      name: "import_markdown",
      arguments: { source_path: ".specs/big", title: "Big", plan, collection: "Inbox", dry_run: true },
    }));

    expect(res.status).toBe(200);
    expect(res.body.result.content[0].text).toContain("Dry run");
  });

  it("does not parse a large body for a caller without a valid token", async () => {
    const res = await post("Bearer plnr_nope", { padding: "x".repeat(500_000) });
    expect(res.status).toBe(401);
  });

  it("gives each token its own quota and says when to retry", async () => {
    const [first, second] = [await bearer(), await bearer()];
    for (let i = 0; i < 120; i++) expect((await post(first, rpc("ping"))).status).toBe(200);

    const limited = await post(first, rpc("ping"));

    expect(limited.status).toBe(429);
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
    expect(limited.body.error.code).toBe("RATE_LIMITED");
    expect((await post(second, rpc("ping"))).status).toBe(200);
  });
});
