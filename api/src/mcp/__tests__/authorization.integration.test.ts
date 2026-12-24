import { beforeEach, describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { mcpHarness } from "./harness.js";

const h = mcpHarness();

const TABLES = ["collections", "tasks", "labels", "habits", "habit_groups", "custom_fields"] as const;
/** Everything the owner has, so any stray write shows up. */
async function snapshot(userId: string, collectionId: string) {
  const rows = await Promise.all([
    ...TABLES.map((table) => pool.query(`SELECT * FROM ${table} WHERE user_id = $1 ORDER BY id`, [userId])),
    pool.query("SELECT * FROM sections WHERE collection_id = $1 ORDER BY id", [collectionId]),
    pool.query("SELECT * FROM task_statuses WHERE collection_id = $1 ORDER BY id", [collectionId]),
    pool.query("SELECT * FROM custom_fields WHERE collection_id = $1 ORDER BY id", [collectionId]),
    pool.query("SELECT v.* FROM task_field_values v JOIN tasks t ON t.id = v.task_id WHERE t.user_id = $1 ORDER BY v.task_id, v.field_id", [userId]),
    pool.query("SELECT m.* FROM comments m JOIN tasks t ON t.id = m.task_id WHERE t.user_id = $1 ORDER BY m.id", [userId]),
    pool.query("SELECT c.* FROM habit_completions c JOIN habits a ON a.id = c.habit_id WHERE a.user_id = $1", [userId]),
    pool.query("SELECT id, undone_at FROM import_manifests WHERE user_id = $1 ORDER BY id", [userId]),
  ]);
  return JSON.stringify(rows.map((result) => result.rows));
}

interface Owned {
  collection: string; section: string; status: string; label: string; field: string; task: string;
  habit: string; group: string; manifest: string; comment: string;
}
let owned: Owned;

beforeEach(async () => {
  const owner = await h.connect();
  await h.ok(owner, "create_collection", { name: "Confidential" });
  const collection = (await pool.query("SELECT id FROM collections WHERE user_id = $1 AND name = 'Confidential'", [h.state.userId])).rows[0].id;
  await h.ok(owner, "create_section", { collection, name: "Confidential section" });
  await h.ok(owner, "create_status", { collection, name: "Confidential status" });
  await h.ok(owner, "create_label", { name: "confidential" });
  const field = h.idIn(await h.ok(owner, "create_custom_field", { name: "Confidential field", collection }));
  const task = h.idIn(await h.ok(owner, "create_task", { title: "Confidential task", collection, fields: { "Confidential field": "x" } }));
  const comment = h.idIn(await h.ok(owner, "add_comment", { task_id: task, body: "Confidential comment" }));
  await h.ok(owner, "create_habit_group", { name: "Confidential group" });
  await h.ok(owner, "create_habit", { name: "Confidential habit" });
  const imported = await h.ok(owner, "import_markdown", { source_path: "secret", title: "Confidential import", plan: "- [ ] a", collection });
  const id = async (sql: string) => (await pool.query(sql, [h.state.userId])).rows[0].id as string;
  owned = {
    collection,
    field,
    task,
    comment,
    section: await id("SELECT s.id FROM sections s JOIN collections c ON c.id = s.collection_id WHERE c.user_id = $1"),
    status: await id("SELECT s.id FROM task_statuses s JOIN collections c ON c.id = s.collection_id WHERE c.user_id = $1 AND s.name = 'Confidential status'"),
    label: await id("SELECT id FROM labels WHERE user_id = $1 AND name = 'confidential'"),
    habit: await id("SELECT id FROM habits WHERE user_id = $1"),
    group: await id("SELECT id FROM habit_groups WHERE user_id = $1 AND name = 'Confidential group'"),
    manifest: /manifest:([0-9a-f-]{36})/.exec(imported)![1]!,
  };
});

/** Every write tool, aimed at the owner's data with arguments that would otherwise succeed. */
function attacks(o: Owned): Record<string, Record<string, unknown>> {
  const spec = { source_path: "evil", title: "Evil", plan: "x" };
  return {
    create_collection: { name: "child", parent: o.collection },
    update_collection: { collection: o.collection, name: "owned" },
    archive_collection: { collection: o.collection },
    delete_collection: { collection: o.collection, confirm: "Confidential" },
    create_section: { collection: o.collection, name: "owned" },
    update_section: { collection: o.collection, section: o.section, name: "owned" },
    delete_section: { collection: o.collection, section: o.section, confirm: "Confidential section" },
    create_label: { name: "mine" },
    update_label: { label: o.label, name: "owned" },
    delete_label: { label: o.label, confirm: "confidential" },
    create_custom_field: { collection: o.collection, name: "owned" },
    update_custom_field: { field: o.field, name: "owned" },
    delete_custom_field: { field: o.field, confirm: "Confidential field" },
    create_status: { collection: o.collection, name: "owned" },
    update_status: { collection: o.collection, status: o.status, name: "owned" },
    delete_status: { collection: o.collection, status: o.status, confirm: "Confidential status" },
    create_task: { title: "owned", collection: o.collection },
    update_task: { id: o.task, title: "owned" },
    complete_task: { id: o.task },
    reopen_task: { id: o.task },
    move_task: { id: o.task, collection: "Mine" },
    postpone_task: { id: o.task },
    bulk_update_tasks: { ids: [o.task], completed: true },
    reschedule_tasks: { ids: [o.task], due: "tomorrow" },
    delete_task: { id: o.task },
    save_task_document: { task_id: o.task, base_revision: 0, append_paragraph: "owned" },
    add_comment: { task_id: o.task, body: "owned" },
    update_comment: { comment_id: o.comment, body: "owned" },
    delete_comment: { comment_id: o.comment },
    create_tasks_batch: { idempotency_key: "k", collection: o.collection, tasks: [{ title: "owned" }] },
    claim_task: { id: o.task },
    release_task: { id: o.task, force: true },
    log_habit: { habit: o.habit },
    create_habit: { name: "owned", group: o.group },
    update_habit: { habit: o.habit, name: "owned" },
    archive_habit: { habit: o.habit },
    delete_habit: { habit: o.habit, confirm: "Confidential habit" },
    create_habit_group: { name: "Mine" },
    update_habit_group: { group: o.group, name: "owned" },
    archive_habit_group: { group: o.group },
    delete_habit_group: { group: o.group, confirm: "Confidential group" },
    import_markdown: { ...spec, collection: o.collection },
    start_import_job: { collection: o.collection, items: [spec] },
    undo_import: { manifest_id: o.manifest },
  };
}

const reads = (o: Owned): Record<string, Record<string, unknown>> => ({
  list_collections: {}, list_labels: {}, list_habits: {}, get_today: {}, get_upcoming: {}, get_inbox: {},
  list_statuses: { collection: o.collection }, list_sections: { collection: o.collection }, list_custom_fields: { collection: o.collection },
  list_activity: { collection: o.collection }, get_collection: { collection: o.collection },
  get_task: { id: o.task }, get_task_document: { id: o.task }, list_task_comments: { task_id: o.task },
  get_habit_history: { habit: o.habit }, search: { query: "Confidential" }, filter_tasks: { query: "today | no date" },
});

describe("MCP authorization", () => {
  it("lists every tool here, so a new tool cannot skip these checks", async () => {
    const names = (await (await h.connect()).listTools()).tools.map((t) => t.name).sort();
    expect(Object.keys({ ...attacks(owned), ...reads(owned), get_import_job: {} }).sort()).toEqual(names);
  });

  it("keeps another user's data unreadable and unchanged", async () => {
    const stranger = await h.connect(["read", "write"], await h.addUser());
    await h.ok(stranger, "create_collection", { name: "Mine" });
    const before = await snapshot(h.state.userId, owned.collection);
    let jobId = "";

    for (const [name, args] of Object.entries({ ...reads(owned), ...attacks(owned) })) {
      const result = await h.call(stranger, name, args);
      jobId ||= /job:([0-9a-f-]{36})/.exec(result.text)?.[1] ?? "";
      // Echoing the id or query the caller sent is fine; the owner's names are not.
      expect(result.text, name).not.toMatch(/Confidential (task|section|status|group|habit|import|comment|field)/);
      expect(await snapshot(h.state.userId, owned.collection), name).toBe(before);
    }
    // The background job is refused too, once it has run.
    await expect.poll(async () => (await h.call(stranger, "get_import_job", { job_id: jobId })).text).toContain("0 created, 0 deduplicated, 1 failed");
    expect(await snapshot(h.state.userId, owned.collection)).toBe(before);
  });

  it("changes nothing for a read-only token, even on its own data", async () => {
    const reader = await h.connect(["read"]);
    const before = await snapshot(h.state.userId, owned.collection);

    for (const [name, args] of Object.entries(attacks(owned))) {
      expect((await h.call(reader, name, args)).isError, name).toBe(true);
    }
    expect(await snapshot(h.state.userId, owned.collection)).toBe(before);
  });

  it("gives a collaborator the shared collection, and keeps owner-only actions to the owner", async () => {
    const friendId = await h.addUser();
    await pool.query("INSERT INTO collaborators (collection_id, user_id) VALUES ($1, $2)", [owned.collection, friendId]);
    const friend = await h.connect(["read", "write"], friendId);

    await h.ok(friend, "create_task", { title: "from friend", collection: owned.collection });
    await h.ok(friend, "add_comment", { task_id: owned.task, body: "hi" });
    await h.ok(friend, "create_custom_field", { collection: owned.collection, name: "from friend" });
    await h.ok(friend, "update_task", { id: owned.task, fields: { "Confidential field": "y" } });
    const before = await snapshot(h.state.userId, owned.collection);
    for (const name of ["update_collection", "archive_collection", "delete_collection", "delete_section", "update_comment", "delete_comment", "delete_label", "undo_import", "delete_habit"]) {
      expect((await h.call(friend, name, attacks(owned)[name]!)).isError, name).toBe(true);
    }
    expect(await snapshot(h.state.userId, owned.collection)).toBe(before);
  });
});
