import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll } from "vitest";
import request from "supertest";
import crypto from "node:crypto";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { createSession, buildCookieName } from "../../services/sessionService.js";
import { createPersonalToken } from "../../services/apiTokenService.js";
import { PUBLIC_BASE_URL } from "../../config.js";
import app from "../../index.js";

const MCP = "/api/v1/mcp";
// Streamable HTTP clients must accept both; the server answers with plain JSON.
const ACCEPT = "application/json, text/event-stream";

let userId: string;

function rpc(method: string, params: object = {}, id = 1) {
  return { jsonrpc: "2.0", id, method, params };
}

const INITIALIZE = rpc("initialize", {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "supertest", version: "1.0.0" },
});

async function bearer(scopes: string[]): Promise<string> {
  const { rawToken } = await createPersonalToken(userId, { name: "mcp", scopes, expiresInDays: 30 });
  return `Bearer ${rawToken}`;
}

describe("POST /api/v1/mcp (real PostgreSQL + Redis)", () => {
  beforeAll(async () => {
    await connectRedis();
  });

  afterAll(async () => {
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });

  beforeEach(async () => {
    userId = crypto.randomUUID();
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ($1, $2, 'x')", [userId, `mcp-route-${userId}@example.com`]);
    await pool.query("INSERT INTO collections (user_id, name, color, is_inbox) VALUES ($1, 'Inbox', '#bababa', true)", [userId]);
  });

  afterEach(async () => {
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
  });

  it("initializes and lists tools over HTTP with a bearer token", async () => {
    const auth = await bearer(["read"]);

    const init = await request(app).post(MCP).set("Authorization", auth).set("Accept", ACCEPT).send(INITIALIZE);
    expect(init.status).toBe(200);
    expect(init.body.result.serverInfo.name).toBe("planner");
    expect(init.body.result.instructions).toContain("collections");

    const list = await request(app).post(MCP).set("Authorization", auth).set("Accept", ACCEPT).send(rpc("tools/list", {}, 2));
    expect(list.status).toBe(200);
    expect(list.body.result.tools.map((t: { name: string }) => t.name)).toContain("get_today");
  });

  it("lets a read-only token call read tools even though every call is a POST", async () => {
    const auth = await bearer(["read"]);

    const res = await request(app)
      .post(MCP)
      .set("Authorization", auth)
      .set("Accept", ACCEPT)
      .send(rpc("tools/call", { name: "get_inbox", arguments: {} }));

    expect(res.status).toBe(200);
    expect(res.body.result.content[0].text).toBe("Inbox is empty.");
  });

  it("creates a task through tools/call with a write token", async () => {
    const auth = await bearer(["read", "write"]);

    const res = await request(app)
      .post(MCP)
      .set("Authorization", auth)
      .set("Accept", ACCEPT)
      .send(rpc("tools/call", { name: "create_task", arguments: { title: "From HTTP" } }));

    expect(res.status).toBe(200);
    expect(res.body.result.isError).toBeFalsy();
    const rows = await pool.query("SELECT title FROM tasks WHERE user_id = $1", [userId]);
    expect(rows.rows).toEqual([{ title: "From HTTP" }]);
  });

  describe("collection status workflow", () => {
    let writeAuth: string;
    let readAuth: string;
    let first: string;
    let second: string;
    let unassigned: string;
    let foreignStatus: string;

    async function call(auth: string, name: string, args: object) {
      const response = await request(app).post(MCP).set("Authorization", auth).set("Accept", ACCEPT)
        .send(rpc("tools/call", { name, arguments: args }));
      expect(response.status).toBe(200);
      return response.body.result;
    }

    beforeEach(async () => {
      [writeAuth, readAuth] = await Promise.all([bearer(["read", "write"]), bearer(["read"])]);
      const { rows: [collection, other] } = await pool.query(
        "INSERT INTO collections (user_id, name, color) VALUES ($1, 'bulletplanner.org', '#c9483b'), ($1, 'Other', '#c9483b') RETURNING id",
        [userId],
      );
      const { rows: [ideas, otherIdeas, otherStatus, todo] } = await pool.query(
        `INSERT INTO task_statuses (collection_id, name, order_value)
         VALUES ($1, 'IDEAS', 0), ($2, 'Ideas', 0), ($2, 'Elsewhere', 1),
                ($1, 'A fazer', 3), ($1, 'Backlog', 1), ($1, 'Fazendo', 2)
         RETURNING id`,
        [collection.id, other.id],
      );
      foreignStatus = otherStatus.id;
      const { rows } = await pool.query(
        `INSERT INTO tasks (user_id, collection_id, status_id, title)
         VALUES ($1, $2, $3, 'Status check first'), ($1, $2, $3, 'Status check second'),
                ($1, $2, NULL, 'Status check unassigned'), ($1, $4, $5, 'Other idea'),
                ($1, $2, $6, 'Queued task')
         RETURNING id`,
        [userId, collection.id, ideas.id, other.id, otherIdeas.id, todo.id],
      );
      [first, second, unassigned] = rows.map((row) => row.id) as [string, string, string];
    });

    it("shows names in collection and search listings, even with read scope", async () => {
      const collection = await call(readAuth, "get_collection", { collection: "bulletplanner.org" });
      const search = await call(readAuth, "search", { query: "Status check" });
      for (const result of [collection, search]) {
        expect(result.content[0].text).toContain(`Status check first · status:IDEAS · id:${first}`);
        expect(result.content[0].text).toContain(`Status check unassigned · no status · id:${unassigned}`);
      }
    });

    it("filters Ideas in the dotted collection and finds both tasks in their new statuses after moving", async () => {
      const filter = async (query: string) => {
        const result = await call(readAuth, "filter_tasks", { query });
        expect(result.isError, result.content[0].text).toBeFalsy();
        return result.content[0].text as string;
      };

      const ideas = await filter("#bulletplanner.org & status:Ideas");
      expect(ideas).toContain(`id:${first}`);
      expect(ideas).toContain(`id:${second}`);
      expect(ideas).not.toContain(`id:${unassigned}`);
      expect(ideas).not.toContain("Other idea");
      expect(await filter('status:"A fazer"')).toContain("Queued task");

      for (const [id, status] of [[first, "Backlog"], [second, "Fazendo"]]) {
        const move = await call(writeAuth, "update_task", { id, status });
        expect(move.isError, move.content[0].text).toBeFalsy();
        expect(await filter(`#bulletplanner.org & status:${status}`)).toContain(`id:${id}`);
      }
      expect(await filter("#bulletplanner.org & status:Ideas")).toBe("No tasks match.");
      expect(await filter("status:Ideas")).toContain("Other idea");
    });

    it("names only the task collection's options when a status is unknown or belongs elsewhere", async () => {
      for (const status of ["Missing", "#Backlog", foreignStatus]) {
        const result = await call(writeAuth, "update_task", { id: first, status });
        expect(result.isError).toBe(true);
        const message = result.content[0].text;
        expect(message).toContain(`No status named "${status}" in the task's collection.`);
        for (const name of ["IDEAS", "Backlog", "Fazendo", "A fazer"]) {
          expect(message).toContain(`${name} (id:`);
        }
        expect(message).not.toContain("Elsewhere");
      }
    });

    it("uses literal status names for moves, including prefixes and spaces", async () => {
      await pool.query(
        `INSERT INTO task_statuses (collection_id, name)
         SELECT collection_id, unnest($2::text[]) FROM tasks WHERE id = $1`,
        [first, ["QA", "#QA", "@Review", " Ready ", "ΟΣ"]],
      );

      for (const [requested, expected] of [["#QA", "#QA"], ["@Review", "@Review"], [" Ready ", " Ready "], ["οσ", "ΟΣ"]]) {
        const result = await call(writeAuth, "update_task", { id: first, status: requested });
        expect(result.isError, result.content[0].text).toBeFalsy();
        const { rows: [task] } = await pool.query(
          "SELECT s.name FROM tasks t JOIN task_statuses s ON s.id = t.status_id WHERE t.id = $1", [first],
        );
        expect(task.name).toBe(expected);
      }
    });

    it("returns a one-line status field that can be used as a filter", async () => {
      const { rows: [status] } = await pool.query(
        `INSERT INTO task_statuses (collection_id, name)
         SELECT collection_id, $2 FROM tasks WHERE id = $1 RETURNING id`,
        [first, "QA&\nReview"],
      );
      const move = await call(writeAuth, "update_task", { id: first, status: status.id });
      expect(move.isError, move.content[0].text).toBeFalsy();
      const field = 'status:"QA&\\nReview"';
      const results = await Promise.all([
        call(readAuth, "get_collection", { collection: "bulletplanner.org" }),
        call(readAuth, "search", { query: "Status check first" }),
        call(readAuth, "filter_tasks", { query: `#bulletplanner.org & ${field}` }),
      ]);
      for (const result of results) {
        expect(result.isError, result.content[0].text).toBeFalsy();
        const text: string = result.content[0].text;
        const line = text.split("\n").find((row) => row.includes("Status check first"));
        expect(line?.endsWith(` · ${field} · id:${first}`)).toBe(true);
      }
    });

    it("filters by status in a hyphenated dotted collection", async () => {
      await pool.query(
        "UPDATE collections SET name = 'my-planner.org' WHERE user_id = $1 AND name = 'bulletplanner.org'", [userId],
      );
      const result = await call(readAuth, "filter_tasks", { query: "#my-planner.org & status:Ideas" });
      expect(result.isError, result.content[0].text).toBeFalsy();
      expect(result.content[0].text).toContain(`id:${first}`);
      expect(result.content[0].text).not.toContain("Other idea");
    });

    it("rejects a status move with read scope and leaves the task in Ideas", async () => {
      const rejected = await call(readAuth, "update_task", { id: first, status: "Backlog" });
      expect(rejected.isError).toBe(true);
      const { rows: [task] } = await pool.query(
        "SELECT s.name FROM tasks t JOIN task_statuses s ON s.id = t.status_id WHERE t.id = $1", [first],
      );
      expect(task.name).toBe("IDEAS");
    });
  });

  it("challenges unauthenticated callers", async () => {
    const res = await request(app).post(MCP).set("Accept", ACCEPT).send(INITIALIZE);

    expect(res.status).toBe(401);
    expect(res.headers["www-authenticate"]).toBe(`Bearer realm="planner", resource_metadata="${PUBLIC_BASE_URL}/.well-known/oauth-protected-resource/api/v1/mcp"`);
  });

  it("creates a nested Kanban collection over HTTP with attributed activity", async () => {
    const auth = await bearer(["read", "write"]);
    await pool.query("INSERT INTO preferences (user_id) VALUES ($1)", [userId]);
    const { rows: [parent] } = await pool.query(
      "INSERT INTO collections (user_id, name, color) VALUES ($1, 'projects', '#c9483b') RETURNING id", [userId],
    );
    const res = await request(app).post(MCP).set("Authorization", auth).set("Accept", ACCEPT)
      .send(rpc("tools/call", {
        name: "create_collection", arguments: { name: "cloud", parent: parent.id, view: "kanban" },
      }));
    expect(res.status).toBe(200);
    expect(res.body.result.isError).toBeFalsy();
    const { rows: [created] } = await pool.query(
      "SELECT id, parent_id FROM collections WHERE user_id = $1 AND name = 'cloud'", [userId],
    );
    expect(created.parent_id).toBe(parent.id);
    expect(res.body.result.content[0].text).toContain(`id:${created.id}`);
    const { rows: [preferences] } = await pool.query("SELECT board_view_modes FROM preferences WHERE user_id = $1", [userId]);
    expect(preferences.board_view_modes[created.id]).toEqual({ layout: "columns", style: "cards", groupBy: "status" });
    const { rows } = await pool.query(
      "SELECT actor_type, actor_label, api_token_id FROM activity_events WHERE entity_id = $1", [created.id],
    );
    expect(rows).toEqual([{ actor_type: "token", actor_label: "mcp", api_token_id: expect.any(String) }]);
  });

  it("refuses browser sessions even with a valid CSRF pair", async () => {
    const session = `${buildCookieName()}=${await createSession(userId)}`;
    const primer = await request(app).get("/api/v1/views/inbox").set("Cookie", session);
    const csrfCookie = (primer.headers["set-cookie"] as unknown as string[])
      .find((c) => c.startsWith("planner_csrf="))!
      .split(";")[0];
    const csrfToken = decodeURIComponent(csrfCookie.split("=")[1]).split(":")[0];

    const res = await request(app)
      .post(MCP)
      .set("Cookie", [session, csrfCookie])
      .set("X-XSRF-TOKEN", csrfToken)
      .set("Accept", ACCEPT)
      .send(INITIALIZE);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("TOKEN_REQUIRED");
  });

  it("answers GET with 405", async () => {
    const res = await request(app).get(MCP).set("Authorization", await bearer(["read"]));

    expect(res.status).toBe(405);
    expect(res.headers.allow).toBe("POST");
  });
});
