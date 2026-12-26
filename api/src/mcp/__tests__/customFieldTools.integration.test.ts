import { beforeEach, describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { mcpHarness } from "./harness.js";

const h = mcpHarness();
type Agent = Awaited<ReturnType<typeof h.connect>>;
let agent: Agent;
let work: string;

beforeEach(async () => {
  agent = await h.connect();
  await pool.query("INSERT INTO collections (user_id, name, color, is_inbox) VALUES ($1, 'Inbox', '#bababa', true)", [h.state.userId]);
  work = h.idIn(await h.ok(agent, "create_collection", { name: "Work" }));
});

const create = async (args: Record<string, unknown>) => h.idIn(await h.ok(agent, "create_custom_field", args));
const taskCount = async () => (await pool.query("SELECT COUNT(*)::int AS n FROM tasks WHERE user_id = $1", [h.state.userId])).rows[0].n;

async function values(taskId: string) {
  const { rows } = await pool.query(
    "SELECT f.id, v.value, v.url FROM task_field_values v JOIN custom_fields f ON f.id = v.field_id WHERE v.task_id = $1 ORDER BY LOWER(f.name)",
    [taskId],
  );
  return rows;
}

describe("MCP custom field tools", () => {
  it("creates, lists, changes and deletes fields of both scopes", async () => {
    const pr = await create({ name: "PR", collection: "Work", icon: "pull-request", link_template: "https://github.com/a/b/pull/{value}" });
    const estimate = await create({ name: "Estimate" });

    expect(await h.ok(agent, "list_custom_fields")).toBe([
      `- Estimate · personal · icon:link · id:${estimate}`,
      `- PR · #Work · icon:pull-request · https://github.com/a/b/pull/{value} · id:${pr}`,
    ].join("\n"));
    expect(await h.ok(agent, "list_custom_fields", { collection: "Inbox" })).not.toContain("PR");

    expect(await h.ok(agent, "update_custom_field", { field: "pr", name: "Pull request", link_template: null })).toContain(`Pull request · #Work · icon:pull-request · id:${pr}`);
    expect((await h.call(agent, "update_custom_field", { field: pr })).isError).toBe(true);
    await h.ok(agent, "delete_custom_field", { field: "Pull request" });
    expect(await h.ok(agent, "list_custom_fields")).not.toContain("Pull request");
  });

  it("sets, shows and removes a field's color", async () => {
    const pr = await create({ name: "PR", collection: "Work", color: "#7dbfb2" });
    expect(await h.ok(agent, "list_custom_fields")).toBe(`- PR · #Work · icon:link · color:#7dbfb2 · id:${pr}`);
    expect(await h.ok(agent, "update_custom_field", { field: "PR", color: "#c98079" })).toContain("color:#c98079");
    expect(await h.ok(agent, "update_custom_field", { field: "PR", color: null })).not.toContain("color:");
    expect((await h.call(agent, "update_custom_field", { field: "PR", color: "reddish" })).text).toContain("Color must be a valid hex");
  });

  it("asks for the id when a name is used in two scopes, unless the collection is given", async () => {
    const shared = await create({ name: "PR", collection: "Work" });
    const personal = await create({ name: "PR" });

    const refused = await h.call(agent, "delete_custom_field", { field: "PR" });
    expect(refused).toMatchObject({ isError: true });
    expect(refused.text).toContain(shared);
    expect(refused.text).toContain(personal);
    await h.ok(agent, "delete_custom_field", { field: "PR", collection: "Work" });
    expect(await h.ok(agent, "list_custom_fields")).toContain(personal);
  });

  it("refuses unsafe templates and asks before deleting a field in use", async () => {
    expect((await h.call(agent, "create_custom_field", { name: "PR", link_template: "javascript:{value}" })).text).toContain("Link template must be");
    await create({ name: "PR" });
    const task = h.idIn(await h.ok(agent, "create_task", { title: "Ship", fields: { PR: "649" } }));

    const refused = await h.call(agent, "delete_custom_field", { field: "PR" });
    expect(refused).toMatchObject({ isError: true });
    expect(refused.text).toContain("1 task value");
    expect(await values(task)).toHaveLength(1);
    await h.ok(agent, "delete_custom_field", { field: "PR", confirm: "PR" });
    expect(await values(task)).toEqual([]);
  });

  it("counts the fields a collection would take with it before deleting it", async () => {
    await create({ name: "PR", collection: "Work" });
    const refused = await h.call(agent, "delete_collection", { collection: "Work" });
    expect(refused).toMatchObject({ isError: true });
    expect(refused.text).toContain("1 custom field");
  });
});

describe("custom fields on MCP tasks", () => {
  it("creates a task with its fields and shows them on every line", async () => {
    const pr = await create({ name: "PR", collection: "Work", link_template: "https://github.com/a/b/pull/{value}" });
    const design = await create({ name: "Penpot Design" });

    const created = await h.ok(agent, "create_task", {
      title: "Ship", collection: "Work", due: "2026-12-09",
      fields: { pr: "649", "penpot design": { value: "Login screen", url: "https://design.penpot.app/#/view?page=1" } },
    });
    const id = h.idIn(created);

    expect(await values(id)).toEqual([
      { id: design, value: "Login screen", url: "https://design.penpot.app/#/view?page=1" },
      { id: pr, value: "649", url: null },
    ]);
    const line = "Penpot Design:Login screen · PR:649";
    expect(created).toContain(line);
    for (const [tool, args] of [["get_task", { id }], ["get_collection", { collection: "Work" }], ["get_today", {}], ["filter_tasks", { query: "#Work" }]] as const) {
      expect(await h.ok(agent, tool, args), tool).toContain(line);
    }
    expect(await h.ok(agent, "get_task", { id })).toContain("- PR: https://github.com/a/b/pull/649");
  });

  it("offers the fields of the place the task lands in: its parent's collection or the Inbox", async () => {
    await create({ name: "PR", collection: "Work" });
    const parent = h.idIn(await h.ok(agent, "create_task", { title: "Parent", collection: "Work" }));

    expect(await h.ok(agent, "create_task", { title: "Child", parent, fields: { PR: "1" } })).toContain("PR:1");
    const refused = await h.call(agent, "create_task", { title: "Loose", fields: { PR: "1" } });
    expect(refused).toMatchObject({ isError: true });
    expect(refused.text).toContain('No custom field named "PR"');
  });

  it("changes only the fields it is given, and null clears one", async () => {
    await create({ name: "PR", collection: "Work" });
    await create({ name: "Branch", collection: "Work" });
    const id = h.idIn(await h.ok(agent, "create_task", { title: "Ship", collection: "Work", fields: { PR: "649", Branch: "feat/x" } }));

    const updated = await h.ok(agent, "update_task", { id, title: "Ship it", fields: { PR: "650" } });
    expect(updated).toContain("Ship it · Branch:feat/x · PR:650");
    expect(await h.ok(agent, "update_task", { id, fields: { branch: null } })).not.toContain("Branch");
    expect(await values(id)).toMatchObject([{ value: "650" }]);
  });

  it("prefers the collection's field over a personal namesake, and clears whichever holds a value", async () => {
    const personal = await create({ name: "PR" });
    const loose = h.idIn(await h.ok(agent, "create_task", { title: "Loose", fields: { PR: "1" } }));
    const shared = await create({ name: "PR", collection: "Work" });
    const id = h.idIn(await h.ok(agent, "create_task", { title: "Ship", collection: "Work", fields: { PR: "2" } }));
    expect(await values(id)).toMatchObject([{ id: shared }]);

    await h.ok(agent, "move_task", { id: loose, collection: "Work" });
    expect(await values(loose)).toMatchObject([{ id: personal, value: "1" }]);
    await h.ok(agent, "update_task", { id: loose, fields: { PR: null } });
    expect(await values(loose)).toEqual([]);
  });

  it("changes the field a moved task brought along rather than its new collection's namesake", async () => {
    const original = await create({ name: "PR", collection: "Work" });
    const id = h.idIn(await h.ok(agent, "create_task", { title: "Ship", collection: "Work", fields: { PR: "649" } }));
    await h.ok(agent, "create_collection", { name: "Later" });
    await create({ name: "PR", collection: "Later" });
    await h.ok(agent, "move_task", { id, collection: "Later" });

    await h.ok(agent, "update_task", { id, fields: { PR: "650" } });
    expect(await values(id)).toEqual([{ id: original, value: "650", url: null }]);
  });

  it("writes nothing when any field is wrong, and lists the names that exist", async () => {
    await create({ name: "PR", collection: "Work" });
    await create({ name: "Estimate" });
    const id = h.idIn(await h.ok(agent, "create_task", { title: "Ship", collection: "Work" }));
    const before = await taskCount();

    for (const bad of [{ PR: "1", Nope: "x" }, { PR: "1", Estimate: { value: "x", url: "javascript:alert(1)" } }, { PR: "1", Estimate: "" }, { PR: "1", pr: "2" }]) {
      expect((await h.call(agent, "create_task", { title: "Half", collection: "Work", fields: bad })).isError, JSON.stringify(bad)).toBe(true);
      expect((await h.call(agent, "update_task", { id, title: "Half", fields: bad })).isError, JSON.stringify(bad)).toBe(true);
    }
    const unknown = await h.call(agent, "update_task", { id, fields: { Nope: "x" } });
    expect(unknown.text).toMatch(/No custom field named "Nope".*Estimate.*PR/);
    expect((await h.call(agent, "update_task", { id, fields: { Estimate: { value: "x", url: "ftp://x" } } })).text).toContain("Estimate:");

    expect(await taskCount()).toBe(before);
    expect(await values(id)).toEqual([]);
    expect((await pool.query("SELECT title FROM tasks WHERE id = $1", [id])).rows[0].title).toBe("Ship");
  });

  it("adds a value beside the others, replaces them with a list and clears them all", async () => {
    await create({ name: "PR", collection: "Work", link_template: "https://github.com/a/b/pull/{value}" });
    const id = h.idIn(await h.ok(agent, "create_task", { title: "Ship", collection: "Work", fields: { PR: ["688", "690"] } }));
    const update = (PR: unknown) => h.ok(agent, "update_task", { id, fields: { PR } });

    expect(await update({ add: "701" })).toContain("PR:688 · PR:690 · PR:701");
    expect(await update({ add: ["701", { value: "Spec", url: "https://x.example/spec" }] })).toContain("PR:688 · PR:690 · PR:701 · PR:Spec");
    const details = await h.ok(agent, "get_task", { id });
    for (const link of ["https://github.com/a/b/pull/688", "https://github.com/a/b/pull/701", "https://x.example/spec"]) expect(details).toContain(`- PR: ${link}`);

    await update(["690", "702"]);
    expect((await values(id)).map((row) => row.value).sort()).toEqual(["690", "702"]);
    await update("703");
    expect(await values(id)).toMatchObject([{ value: "703" }]);
    await update({ add: "704" });
    expect(await update(null)).not.toContain("PR:");
  });

  it("refuses an empty list and a value mixed with add, and names the field of a bad value in a list", async () => {
    await create({ name: "PR", collection: "Work" });
    const id = h.idIn(await h.ok(agent, "create_task", { title: "Ship", collection: "Work", fields: { PR: "688" } }));
    for (const PR of [[], { add: [] }, { value: "1", add: "2" }, ["1", ""]]) {
      expect((await h.call(agent, "update_task", { id, fields: { PR } })).isError, JSON.stringify(PR)).toBe(true);
    }
    expect((await h.call(agent, "update_task", { id, fields: { PR: { add: ["1", ""] } } })).text).toContain("PR:");
    expect(await values(id)).toMatchObject([{ value: "688" }]);
  });

  it("keeps another member's personal field out of reach", async () => {
    const friendId = await h.addUser();
    await pool.query("INSERT INTO collaborators (collection_id, user_id) VALUES ($1, $2)", [work, friendId]);
    await create({ name: "Estimate" });
    await create({ name: "PR", collection: "Work" });
    const id = h.idIn(await h.ok(agent, "create_task", { title: "Ship", collection: "Work", fields: { Estimate: "3 days" } }));
    const friend = await h.connect(["read", "write"], friendId);

    expect(await h.ok(friend, "get_task", { id })).toContain("Estimate:3 days");
    const refused = await h.call(friend, "update_task", { id, fields: { Estimate: "1 day" } });
    expect(refused).toMatchObject({ isError: true });
    expect(refused.text).toContain("PR");
    expect(await h.ok(friend, "update_task", { id, fields: { PR: "649" } })).toContain("Estimate:3 days · PR:649");
  });
});
