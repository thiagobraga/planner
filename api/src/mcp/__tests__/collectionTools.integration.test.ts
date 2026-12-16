import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { mcpHarness } from "./harness.js";

const h = mcpHarness();

const row = async (id: string) => (await pool.query("SELECT * FROM collections WHERE id = $1", [id])).rows[0];
const owned = async () => (await pool.query("SELECT id FROM collections WHERE user_id = $1", [h.state.userId])).rowCount;

async function agentWith(...names: string[]) {
  const agent = await h.connect();
  const ids: string[] = [];
  for (const name of names) ids.push(h.idIn(await h.ok(agent, "create_collection", { name })));
  return { agent, ids };
}

describe("MCP collection tools", () => {
  it("renames, recolors, nests, promotes and reorders a collection", async () => {
    const { agent, ids: [work, home, notes] } = await agentWith("Work", "Home", "Notes");

    await h.ok(agent, "update_collection", { collection: "Home", name: "House", color: "#123456", parent: "Work" });
    expect(await row(home!)).toMatchObject({ name: "House", color: "#123456", parent_id: work });

    await h.ok(agent, "update_collection", { collection: "House", parent: null, position: 0 });
    expect((await row(home!)).parent_id).toBeNull();
    const { rows } = await pool.query("SELECT id FROM collections WHERE user_id = $1 ORDER BY order_value", [h.state.userId]);
    expect(rows.map((r) => r.id)).toEqual([home, work, notes]);
  });

  it("refuses the Inbox as a parent and a move that would nest more than 4 deep", async () => {
    const { agent, ids: [a, b, c, d, e] } = await agentWith("A", "B", "C", "D", "E");
    const inbox = (await pool.query(
      "INSERT INTO collections (id, user_id, name, color, is_inbox) VALUES (gen_random_uuid(), $1, 'Inbox', '#c9483b', true) RETURNING id",
      [h.state.userId],
    )).rows[0].id as string;
    expect((await h.call(agent, "update_collection", { collection: a, parent: inbox })).isError).toBe(true);
    expect((await h.call(agent, "update_collection", { collection: inbox, parent: a })).isError).toBe(true);

    await h.ok(agent, "update_collection", { collection: b, parent: a });
    await h.ok(agent, "update_collection", { collection: c, parent: b });
    await h.ok(agent, "update_collection", { collection: e, parent: d });
    const tooDeep = await h.call(agent, "update_collection", { collection: d, parent: c });

    expect(tooDeep.text).toContain("MAX_DEPTH_EXCEEDED");
    expect((await row(d!)).parent_id).toBeNull();
  });

  it("needs the exact name before deleting a collection with content, and counts it", async () => {
    const { agent, ids: [work] } = await agentWith("Work");
    await h.ok(agent, "create_collection", { name: "Sub", parent: "Work" });
    await h.ok(agent, "create_task", { title: "One", collection: "Work" });
    await h.ok(agent, "create_task", { title: "Two", collection: "Sub" });

    const refused = await h.call(agent, "delete_collection", { collection: "Work" });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("1 subcollection");
    expect(refused.text).toContain("2 tasks");
    expect(await owned()).toBe(2);

    await h.ok(agent, "delete_collection", { collection: "Work", confirm: "Work" });
    expect(await owned()).toBe(0);
    const activity = await pool.query("SELECT event_type FROM activity_events WHERE entity_id = $1 ORDER BY created_at", [work]);
    expect(activity.rows.map((r) => r.event_type)).toEqual(["collection_created", "collection_deleted"]);
  });

  it("deletes an empty collection directly and archives one with content", async () => {
    const { agent, ids: [, kept] } = await agentWith("Empty", "Old");
    await h.ok(agent, "create_task", { title: "Keep me", collection: "Old" });

    await h.ok(agent, "delete_collection", { collection: "Empty" });
    await h.ok(agent, "archive_collection", { collection: "Old" });

    expect((await row(kept!)).is_archived).toBe(true);
    expect((await pool.query("SELECT 1 FROM tasks WHERE collection_id = $1", [kept])).rowCount).toBe(1);
  });

  it("is hidden from read-only callers and does not reach other users", async () => {
    const { ids: [mine] } = await agentWith("Mine");

    const reader = await h.connect(["read"]);
    const names = (await reader.listTools()).tools.map((t) => t.name);
    for (const name of ["update_collection", "archive_collection", "delete_collection"]) expect(names).not.toContain(name);

    const stranger = await h.connect(["read", "write"], await h.addUser());
    expect((await h.call(stranger, "update_collection", { collection: mine, name: "Taken" })).isError).toBe(true);
    expect((await h.call(stranger, "delete_collection", { collection: mine, confirm: "Mine" })).isError).toBe(true);
    expect((await row(mine!)).name).toBe("Mine");
  });
});
