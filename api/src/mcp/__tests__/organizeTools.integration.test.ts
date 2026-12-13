import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { mcpHarness } from "./harness.js";

const h = mcpHarness();

const one = async (sql: string, id: string) => (await pool.query(sql, [id])).rows[0];
const task = (id: string) => one("SELECT * FROM tasks WHERE id = $1", id);
const status = (id: string) => one("SELECT * FROM task_statuses WHERE id = $1", id);
const section = (id: string) => one("SELECT * FROM sections WHERE id = $1", id);
const label = (id: string) => one("SELECT * FROM labels WHERE id = $1", id);

async function agentInWork() {
  const agent = await h.connect();
  const work = h.idIn(await h.ok(agent, "create_collection", { name: "Work" }));
  return { agent, work };
}

describe("MCP section, label and status tools", () => {
  it("creates, renames, reorders and deletes sections, keeping their tasks", async () => {
    const { agent } = await agentInWork();
    const first = h.idIn(await h.ok(agent, "create_section", { collection: "Work", name: "Now" }));
    const second = h.idIn(await h.ok(agent, "create_section", { collection: "Work", name: "Later" }));

    await h.ok(agent, "update_section", { collection: "Work", section: "later", name: "Next", position: 0 });
    expect((await section(second)).name).toBe("Next");
    expect((await section(second)).order_value).toBeLessThan((await section(first)).order_value);
    expect(await h.ok(agent, "list_sections", { collection: "Work" })).toMatch(new RegExp(`Next · id:${second}[\\s\\S]*Now · id:${first}`));

    const taskId = h.idIn(await h.ok(agent, "create_task", { title: "Ship", collection: "Work" }));
    await h.ok(agent, "move_task", { id: taskId, collection: "Work", section: "Next" });
    expect((await task(taskId)).section_id).toBe(second);
    await h.ok(agent, "delete_section", { collection: "Work", section: "Next" });

    expect(await section(second)).toBeUndefined();
    expect((await task(taskId)).section_id).toBeNull();
  });

  it("creates, edits and deletes labels, asking first when tasks carry one", async () => {
    const { agent } = await agentInWork();
    const id = h.idIn(await h.ok(agent, "create_label", { name: "urgent" }));
    await h.ok(agent, "update_label", { label: "urgent", name: "soon", color: "#123456" });
    expect(await label(id)).toMatchObject({ name: "soon", color: "#123456" });

    await h.ok(agent, "create_task", { title: "Ship", collection: "Work", labels: ["soon"] });
    const refused = await h.call(agent, "delete_label", { label: "soon" });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("1 task label");

    await h.ok(agent, "delete_label", { label: "soon", confirm: "soon" });
    expect(await label(id)).toBeUndefined();
  });

  it("creates statuses, sets the completion status and workflow routes", async () => {
    const { agent, work } = await agentInWork();
    const todo = h.idIn(await h.ok(agent, "create_status", { collection: "Work", name: "Todo" }));
    const review = h.idIn(await h.ok(agent, "create_status", { collection: "Work", name: "Review" }));
    const done = h.idIn(await h.ok(agent, "create_status", { collection: "Work", name: "Done", color: "#123456" }));

    await h.ok(agent, "update_status", { collection: "Work", status: "Done", completion: true, position: 2 });
    await h.ok(agent, "update_status", { collection: "Work", status: "Review", name: "QA", accept: "Done", reject: "Todo", next: "Done" });

    expect((await one("SELECT completion_status_id FROM collections WHERE id = $1", work)).completion_status_id).toBe(done);
    expect(await status(review)).toMatchObject({
      name: "QA", accept_status_id: done, reject_status_id: todo, next_status_mode: "custom", next_status_id: done,
    });

    await h.ok(agent, "update_status", { collection: "Work", status: "QA", next: null });
    expect(await status(review)).toMatchObject({ next_status_mode: "disabled", next_status_id: null });
  });

  it("asks before clearing a status from tasks, and can reassign them instead", async () => {
    const { agent } = await agentInWork();
    await h.ok(agent, "create_status", { collection: "Work", name: "Done" });
    const todo = h.idIn(await h.ok(agent, "create_status", { collection: "Work", name: "Todo" }));
    const doing = h.idIn(await h.ok(agent, "create_status", { collection: "Work", name: "Doing" }));
    const taskId = h.idIn(await h.ok(agent, "create_task", { title: "Ship", collection: "Work" }));
    await h.ok(agent, "update_task", { id: taskId, status: "Todo" });

    const refused = await h.call(agent, "delete_status", { collection: "Work", status: "Todo" });
    expect(refused.text).toContain("1 task status");
    expect(await status(todo)).toBeDefined();

    await h.ok(agent, "delete_status", { collection: "Work", status: "Todo", move_tasks_to: "Doing" });
    expect(await status(todo)).toBeUndefined();
    expect((await task(taskId)).status_id).toBe(doing);
  });

  it("is hidden from read-only callers and does not reach other users", async () => {
    const { agent, work } = await agentInWork();
    const sectionId = h.idIn(await h.ok(agent, "create_section", { collection: "Work", name: "Now" }));
    await h.ok(agent, "create_label", { name: "private" });

    const reader = await h.connect(["read"]);
    const names = (await reader.listTools()).tools.map((t) => t.name);
    expect(names).toContain("list_sections");
    for (const name of ["create_section", "delete_section", "create_label", "delete_label", "create_status", "delete_status"]) {
      expect(names).not.toContain(name);
    }

    const stranger = await h.connect(["read", "write"], await h.addUser());
    expect((await h.call(stranger, "delete_section", { collection: work, section: sectionId })).isError).toBe(true);
    expect((await h.call(stranger, "delete_label", { label: "private", confirm: "private" })).isError).toBe(true);
    expect((await h.call(stranger, "create_status", { collection: work, name: "Sneaky" })).isError).toBe(true);
    expect(await section(sectionId)).toBeDefined();
  });
});
