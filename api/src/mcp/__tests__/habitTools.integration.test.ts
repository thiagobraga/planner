import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { mcpHarness } from "./harness.js";

const h = mcpHarness();

const habitRow = async (id: string) => (await pool.query("SELECT * FROM habits WHERE id = $1", [id])).rows[0];
const habitCount = async () => (await pool.query("SELECT id FROM habits WHERE user_id = $1", [h.state.userId])).rowCount;

describe("MCP habit tools", () => {
  it("creates a grouped habit with a sub-habit and lists the hierarchy", async () => {
    const agent = await h.connect();
    const groupId = h.idIn(await h.ok(agent, "create_habit_group", { name: "Morning", icon: "🌿" }));
    const parentId = h.idIn(await h.ok(agent, "create_habit", { name: "Exercise", group: "morning" }));
    const childId = h.idIn(await h.ok(agent, "create_habit", { name: "Stretch", parent: "Exercise" }));

    expect(await habitRow(parentId)).toMatchObject({ group_id: groupId, parent_id: null });
    expect(await habitRow(childId)).toMatchObject({ group_id: null, parent_id: parentId });
    const listing = await h.ok(agent, "list_habits");
    expect(listing).toContain("group Morning");
    expect(listing).toContain("sub-habit of Exercise");
    expect(listing).toContain(`Morning 🌿 · id:${groupId}`);
  });

  it("renames, regroups, promotes and reorders a habit", async () => {
    const agent = await h.connect();
    await h.ok(agent, "create_habit_group", { name: "Night" });
    const first = h.idIn(await h.ok(agent, "create_habit", { name: "Read" }));
    const second = h.idIn(await h.ok(agent, "create_habit", { name: "Journal" }));

    await h.ok(agent, "update_habit", { habit: "Journal", position: 0 });
    expect((await habitRow(second)).order_value).toBeLessThan((await habitRow(first)).order_value);

    await h.ok(agent, "update_habit", { habit: first, name: "Read books", group: "Night" });
    expect((await habitRow(first)).name).toBe("Read books");
    expect((await habitRow(first)).group_id).not.toBeNull();

    await h.ok(agent, "update_habit", { habit: second, parent: first });
    expect((await habitRow(second)).parent_id).toBe(first);
    await h.ok(agent, "update_habit", { habit: second, parent: null });
    expect((await habitRow(second)).parent_id).toBeNull();
  });

  it("reads completion history for a date range", async () => {
    const agent = await h.connect();
    await h.ok(agent, "create_habit", { name: "Read" });
    for (const date of ["2026-11-01", "2026-12-01", "2026-12-08"]) {
      await h.ok(agent, "log_habit", { habit: "Read", date });
    }

    const history = await h.ok(agent, "get_habit_history", { habit: "Read", from: "2026-12-01", to: "2026-12-09" });
    expect(history).toContain("2026-12-01, 2026-12-08");
    expect(history).not.toContain("2026-11-01");
  });

  it("needs the exact name before deleting a habit that has history, and says what goes", async () => {
    const agent = await h.connect();
    await h.ok(agent, "create_habit", { name: "Exercise" });
    await h.ok(agent, "create_habit", { name: "Stretch", parent: "Exercise" });
    await h.ok(agent, "log_habit", { habit: "Stretch", date: "2026-12-01" });

    const refused = await h.call(agent, "delete_habit", { habit: "Exercise" });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("1 sub-habit");
    expect(refused.text).toContain("1 completion");
    expect((await h.call(agent, "delete_habit", { habit: "Exercise", confirm: "exercise " })).isError).toBe(true);
    expect(await habitCount()).toBe(2);

    await h.ok(agent, "delete_habit", { habit: "Exercise", confirm: "Exercise" });
    expect(await habitCount()).toBe(0);
  });

  it("deletes an unused habit directly and archives one with history", async () => {
    const agent = await h.connect();
    await h.ok(agent, "create_habit", { name: "Typo" });
    await h.ok(agent, "delete_habit", { habit: "Typo" });
    const id = h.idIn(await h.ok(agent, "create_habit", { name: "Old" }));
    await h.ok(agent, "log_habit", { habit: "Old", date: "2026-12-01" });

    await h.ok(agent, "archive_habit", { habit: "Old" });

    expect((await habitRow(id)).archived_at).not.toBeNull();
    expect((await pool.query("SELECT 1 FROM habit_completions WHERE habit_id = $1", [id])).rowCount).toBe(1);
    expect(await h.ok(agent, "list_habits")).toBe("No habits.");
  });

  it("edits, archives and deletes groups, keeping habits on delete", async () => {
    const agent = await h.connect();
    const groupId = h.idIn(await h.ok(agent, "create_habit_group", { name: "Morning" }));
    await h.ok(agent, "create_habit_group", { name: "Night" });
    const habitId = h.idIn(await h.ok(agent, "create_habit", { name: "Read", group: "Morning" }));

    await h.ok(agent, "update_habit_group", { group: "Morning", name: "Dawn", icon: "☀", position: 1 });
    const { rows: [group] } = await pool.query("SELECT * FROM habit_groups WHERE id = $1", [groupId]);
    expect(group).toMatchObject({ name: "Dawn", icon: "☀" });

    expect(await h.ok(agent, "delete_habit_group", { group: "Dawn" })).toContain("1 habit was ungrouped");
    expect((await habitRow(habitId)).group_id).toBeNull();

    await h.ok(agent, "update_habit", { habit: "Read", group: "Night" });
    await h.ok(agent, "archive_habit_group", { group: "Night" });
    expect((await habitRow(habitId)).archived_at).not.toBeNull();
  });

  it("hides write tools from read-only callers and keeps users apart", async () => {
    const owner = await h.connect();
    const habitId = h.idIn(await h.ok(owner, "create_habit", { name: "Private" }));

    const reader = await h.connect(["read"]);
    const names = (await reader.listTools()).tools.map((t) => t.name);
    expect(names).toContain("get_habit_history");
    for (const name of ["create_habit", "update_habit", "archive_habit", "delete_habit", "create_habit_group", "delete_habit_group"]) {
      expect(names).not.toContain(name);
    }

    const stranger = await h.connect(["read", "write"], await h.addUser());
    for (const habit of [habitId, "Private"]) {
      expect((await h.call(stranger, "delete_habit", { habit, confirm: "Private" })).isError).toBe(true);
      expect((await h.call(stranger, "update_habit", { habit, name: "Taken" })).isError).toBe(true);
    }
    expect((await habitRow(habitId)).name).toBe("Private");
  });
});
