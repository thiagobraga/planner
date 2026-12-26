import { describe, it, expect, beforeEach } from "vitest";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import pool from "../../db/pool.js";
import { putTaskDocument } from "../../services/documentService.js";
import { mcpHarness } from "./harness.js";

const { state, connect, call } = mcpHarness();
let taskId: string;
let client: Client;

async function storedTask() {
  return (await pool.query("SELECT title, description FROM tasks WHERE id = $1", [taskId])).rows[0];
}

describe("MCP update_task notes on tasks with a document (real PostgreSQL + Redis)", () => {
  beforeEach(async () => {
    const collection = await pool.query<{ id: string }>(
      "INSERT INTO collections (user_id, name, color, is_inbox) VALUES ($1, 'Inbox', '#bababa', true) RETURNING id",
      [state.userId],
    );
    const task = await pool.query<{ id: string }>(
      "INSERT INTO tasks (user_id, collection_id, title, description, order_value) VALUES ($1, $2, 'Plan', 'Old notes', 0) RETURNING id",
      [state.userId, collection.rows[0].id],
    );
    taskId = task.rows[0].id;
    client = await connect();
  });

  it("still replaces notes on a task without a document", async () => {
    const result = await call(client, "update_task", { id: taskId, notes: "New notes" });
    expect(result.isError).toBe(false);
    expect(await storedTask()).toEqual({ title: "Plan", description: "New notes" });
  });

  it("refuses to replace notes once a document exists, leaving the task as it was", async () => {
    await putTaskDocument(taskId, state.userId, {
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Rich" }] }] },
      baseRevision: 0,
    });

    for (const notes of ["Plain", "", null]) {
      const result = await call(client, "update_task", { id: taskId, title: "Renamed", notes });
      expect(result.isError).toBe(true);
      expect(result.text).toMatch(/^DOCUMENT_EXISTS: .*revision 1/);
    }
    expect(await storedTask()).toEqual({ title: "Plan", description: "Rich" });

    const renamed = await call(client, "update_task", { id: taskId, title: "Renamed" });
    expect(renamed.isError).toBe(false);
    expect(await storedTask()).toEqual({ title: "Renamed", description: "Rich" });
  });
});
