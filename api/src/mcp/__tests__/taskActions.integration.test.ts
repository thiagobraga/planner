import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { mcpHarness } from "./harness.js";

const h = mcpHarness();

const task = async (id: string) =>
  (await pool.query("SELECT *, to_char(due_date, 'YYYY-MM-DD') AS due FROM tasks WHERE id = $1", [id])).rows[0];

async function agentInWork(titles: string[] = []) {
  const agent = await h.connect();
  await h.ok(agent, "create_collection", { name: "Work" });
  const ids: string[] = [];
  for (const title of titles) ids.push(h.idIn(await h.ok(agent, "create_task", { title, collection: "Work" })));
  return { agent, ids };
}

describe("MCP task actions", () => {
  it("reorders a task among its siblings, at the top level and in a section", async () => {
    const { agent, ids: [a, b, c] } = await agentInWork(["A", "B", "C"]);
    await h.ok(agent, "move_task", { id: c, position: 0 });
    const order = async () =>
      (await pool.query("SELECT id FROM tasks WHERE id = ANY($1) ORDER BY order_value", [[a, b, c]])).rows.map((r) => r.id);
    expect(await order()).toEqual([c, a, b]);

    await h.ok(agent, "create_section", { collection: "Work", name: "Now" });
    await h.ok(agent, "move_task", { id: a, collection: "Work", section: "Now" });
    await h.ok(agent, "move_task", { id: b, collection: "Work", section: "Now", position: 0 });
    expect((await order()).filter((id) => id !== c)).toEqual([b, a]);
  });

  it("postpones a recurring task and refuses a one-off", async () => {
    const { agent, ids: [once] } = await agentInWork(["Once"]);
    const weekly = h.idIn(await h.ok(agent, "create_task", { title: "Weekly", due: "every monday", collection: "Work" }));
    const before = (await task(weekly)).due as string;

    await h.ok(agent, "postpone_task", { id: weekly });

    expect((await task(weekly)).due > before).toBe(true);
    expect((await h.call(agent, "postpone_task", { id: once })).isError).toBe(true);
  });

  it("edits type and duration", async () => {
    const { agent, ids: [a] } = await agentInWork(["A"]);
    await h.ok(agent, "update_task", { id: a, type: "event", duration_minutes: 45 });
    expect(await task(a!)).toMatchObject({ type: "event", duration_minutes: 45 });
    await h.ok(agent, "update_task", { id: a, duration_minutes: null });
    expect((await task(a!)).duration_minutes).toBeNull();
  });

  it("creates a task with a duration", async () => {
    const { agent } = await agentInWork();
    const id = h.idIn(await h.ok(agent, "create_task", { title: "Call", collection: "Work", duration_minutes: 30 }));
    expect((await task(id)).duration_minutes).toBe(30);
  });

  it("changes many tasks in one call and reports each failure without stopping", async () => {
    const { agent, ids: [a, b] } = await agentInWork(["A", "B"]);
    await h.ok(agent, "create_collection", { name: "Done things" });
    const missing = "00000000-0000-4000-8000-000000000000";

    const report = await h.ok(agent, "bulk_update_tasks", {
      ids: [a, missing, b], priority: 1, due: "2026-12-20", collection: "Done things", completed: true,
    });

    expect(report).toContain("2 of 3");
    expect(report).toContain(`failed id:${missing}`);
    for (const id of [a!, b!]) expect(await task(id)).toMatchObject({ priority: 1, due: "2026-12-20", is_completed: true });
    const moved = await pool.query(
      "SELECT DISTINCT c.name FROM tasks t JOIN collections c ON c.id = t.collection_id WHERE t.id = ANY($1)", [[a, b]],
    );
    expect(moved.rows).toEqual([{ name: "Done things" }]);
    await h.ok(agent, "bulk_update_tasks", { ids: [a], completed: false });
    expect((await task(a!)).is_completed).toBe(false);
  });

  it("shows section and status on write results and listings", async () => {
    const { agent } = await agentInWork();
    await h.ok(agent, "create_section", { collection: "Work", name: "Now" });
    await h.ok(agent, "create_status", { collection: "Work", name: "Done" });
    await h.ok(agent, "create_status", { collection: "Work", name: "Doing" });
    const id = h.idIn(await h.ok(agent, "create_task", { title: "Ship", collection: "Work", due: "today" }));

    expect(await h.ok(agent, "move_task", { id, collection: "Work", section: "Now" })).toContain("section:Now");
    expect(await h.ok(agent, "update_task", { id, status: "Doing" })).toContain("status:Doing");
    for (const [tool, args] of [["get_today", {}], ["get_upcoming", {}], ["filter_tasks", { query: "#Work" }]] as const) {
      const listing = await h.ok(agent, tool, args);
      expect(listing, tool).toContain("section:Now");
      expect(listing, tool).toContain("status:Doing");
    }
    const summary = await h.ok(agent, "get_task", { id, summary: true });
    expect(summary).toContain("section:Now");
    expect(summary).not.toContain("Document revision");
  });

  it("pages through listings longer than 100 tasks", async () => {
    const { agent } = await agentInWork();
    const items = Array.from({ length: 105 }, (_, i) => ({ title: `Item ${String(i).padStart(3, "0")}` }));
    const work = (await pool.query("SELECT id FROM collections WHERE user_id = $1", [h.state.userId])).rows[0].id;
    for (const [i, item] of items.entries()) {
      await pool.query(
        "INSERT INTO tasks (id, user_id, collection_id, title, order_value, due_date) VALUES (gen_random_uuid(), $1, $2, $3, $4, '2026-12-09')",
        [h.state.userId, work, item.title, i],
      );
    }
    for (const [tool, args] of [["get_collection", { collection: "Work" }], ["get_today", {}], ["filter_tasks", { query: "#Work" }]] as const) {
      const first = await h.ok(agent, tool, args);
      expect(first, tool).toContain("...and 5 more. Call again with offset: 100.");
      const second = await h.ok(agent, tool, { ...args, offset: 100 });
      expect(second.match(/Item \d{3}/g), tool).toHaveLength(5);
      expect(second, tool).not.toContain("offset: ");
    }
  });
});

describe("MCP comments", () => {
  it("edits and deletes a comment, and keeps another author's comment from being edited", async () => {
    const { agent, ids: [id] } = await agentInWork(["A"]);
    const commentId = /comment id:([0-9a-f-]{36})/.exec(await h.ok(agent, "add_comment", { task_id: id, body: "draft" }))![1]!;
    const friendId = await h.addUser();
    await pool.query("INSERT INTO collaborators (collection_id, user_id) SELECT collection_id, $2 FROM tasks WHERE id = $1", [id, friendId]);
    const friend = await h.connect(["read", "write"], friendId);

    expect((await h.call(friend, "update_comment", { comment_id: commentId, body: "hijack" })).isError).toBe(true);
    await h.ok(agent, "update_comment", { comment_id: commentId, body: "final" });
    expect(await h.ok(agent, "list_task_comments", { task_id: id })).toContain("final");

    expect((await h.call(friend, "delete_comment", { comment_id: commentId })).isError).toBe(true);
    await h.ok(agent, "delete_comment", { comment_id: commentId });
    expect(await h.ok(agent, "list_task_comments", { task_id: id })).toBe("No comments.");
  });
});
