import type { PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { deleteCollection } from "../collectionService.js";
import { createCustomField, listCustomFields } from "../customFieldService.js";
import { lockFieldsToSet, setTaskFields, writeTaskFields } from "../customField/values.js";
import { validateFieldValue } from "../customField/validate.js";
import { updateTask } from "../taskService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const { state } = h;

const set = (taskId: string, userId: string, fieldId: string, value: string) =>
  setTaskFields(taskId, userId, [validateFieldValue(fieldId, { value })]);

async function valuesOf(taskId: string) {
  const { rows } = await pool.query(
    `SELECT f.id, f.name, f.user_id, v.value FROM task_field_values v JOIN custom_fields f ON f.id = v.field_id WHERE v.task_id = $1 ORDER BY f.name`,
    [taskId],
  );
  return rows;
}

/** A field of `from` with a value on a task that has since moved to `to`. */
async function movedValue(from: string, to: string, name: string, value: string, linkTemplate: string | null = null) {
  const { userId } = state.owner;
  const field = await createCustomField(userId, { name, collectionId: from, linkTemplate });
  const task = await h.addTask(userId, from, `Task of ${name}`);
  await set(task.id, userId, field.id, value);
  await updateTask(task.id, userId, { collectionId: to });
  return { fieldId: field.id, taskId: task.id };
}

describe("deleting a collection with custom fields", () => {
  it("keeps the fields still used elsewhere as the owner's, and drops the rest", async () => {
    const { owner } = state;
    const doomed = await h.addCollection(owner.userId, "Site");
    const { fieldId, taskId } = await movedValue(doomed, owner.collectionId, "PR", "649", "https://github.com/a/b/pull/{value}");
    const inside = await createCustomField(owner.userId, { name: "Only here", collectionId: doomed });
    const task = await h.addTask(owner.userId, doomed);
    await set(task.id, owner.userId, inside.id, "x");

    await deleteCollection(doomed, owner.userId);

    expect(await valuesOf(taskId)).toEqual([{ id: fieldId, name: "PR", user_id: owner.userId, value: "649" }]);
    expect(await listCustomFields(owner.userId)).toMatchObject([
      { id: fieldId, userId: owner.userId, collectionId: null, name: "PR", linkTemplate: "https://github.com/a/b/pull/{value}" },
    ]);
    await expect.poll(() => h.eventsFor(fieldId).at(-1)).toMatchObject({
      entityType: "custom_field", eventType: "updated", userId: owner.userId, payload: { userId: owner.userId, collectionId: null, name: "PR" },
    });
    expect(h.eventsFor(fieldId).at(-1)!.collectionId ?? null).toBeNull();
    expect((await h.activityFor(fieldId)).at(-1)).toMatchObject({ event_type: "custom_field_updated", collection_id: null });
  });

  it("covers child collections, naming each kept field after its collection when the name is taken", async () => {
    const { owner } = state;
    const parent = await h.addCollection(owner.userId, "Site");
    const child = await h.addCollection(owner.userId, "Blog", parent);
    const grandchild = await h.addCollection(owner.userId, "Drafts", child);
    await createCustomField(owner.userId, { name: "pr" });
    await createCustomField(owner.userId, { name: "PR (Site)" });
    const kept = [
      await movedValue(parent, owner.collectionId, "PR", "1"),
      await movedValue(child, owner.collectionId, "PR", "2"),
      await movedValue(grandchild, owner.collectionId, "Branch", "feat/x"),
    ];
    // Moved between two collections that both go away, so nothing outside uses it.
    await movedValue(child, parent, "Internal", "x");

    await deleteCollection(parent, owner.userId);

    expect((await Promise.all(kept.map(({ taskId }) => valuesOf(taskId)))).flat().map(({ name, value }) => [name, value])).toEqual([
      ["PR (Site 2)", "1"],
      ["PR (Blog)", "2"],
      ["Branch", "feat/x"],
    ]);
    expect((await listCustomFields(owner.userId)).map((f) => f.name).sort()).toEqual(["Branch", "PR (Blog)", "PR (Site 2)", "PR (Site)", "pr"]);
  });

  it("fits a long name and a long collection name in 60 characters", async () => {
    const { owner } = state;
    const name = "Name ".repeat(12).trim();
    await createCustomField(owner.userId, { name });
    const doomed = await h.addCollection(owner.userId, "Collection ".repeat(10).trim());
    const { taskId } = await movedValue(doomed, owner.collectionId, name, "1");

    await deleteCollection(doomed, owner.userId);

    const [kept] = await valuesOf(taskId);
    expect(kept.name.length).toBeLessThanOrEqual(60);
    expect(kept.name).toMatch(/^Name Name .*\(Collection .*\)$/);
  });

  it("waits for a value being set, and keeps it", async () => {
    const { owner } = state;
    const doomed = await h.addCollection(owner.userId, "Site");
    const { fieldId, taskId } = await movedValue(doomed, owner.collectionId, "PR", "649");

    await deleteDuring(doomed, "FROM custom_fields WHERE collection_id", async (client) => {
      const changes = [validateFieldValue(fieldId, { value: "650" })];
      const fields = await lockFieldsToSet(client, owner.userId, changes);
      await writeTaskFields(client, { id: taskId, collection_id: owner.collectionId }, fields, changes);
    });

    expect(await valuesOf(taskId)).toMatchObject([{ id: fieldId, user_id: owner.userId, value: "650" }]);
  });

  it("keeps the values of a task that is being moved out", async () => {
    const { owner } = state;
    const doomed = await h.addCollection(owner.userId, "Site");
    const field = await createCustomField(owner.userId, { name: "PR", collectionId: doomed });
    const task = await h.addTask(owner.userId, doomed);
    await set(task.id, owner.userId, field.id, "649");

    await deleteDuring(doomed, "DELETE FROM tasks", (client) =>
      client.query("UPDATE tasks SET collection_id = $2 WHERE id = $1", [task.id, owner.collectionId]));

    expect(await valuesOf(task.id)).toMatchObject([{ id: field.id, user_id: owner.userId, value: "649" }]);
  });
});

/** Deletes the collection while `work` is uncommitted, committing it once the delete is stuck on the given statement. */
async function deleteDuring(collectionId: string, waitsOn: string, work: (client: PoolClient) => Promise<unknown>) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await work(client);
    const deleted = deleteCollection(collectionId, state.owner.userId);
    await expect.poll(async () => {
      const { rows } = await pool.query(
        "SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%' || $1 || '%' AND $2 = ANY(pg_blocking_pids(pid))",
        [waitsOn, (client as PoolClient & { processID: number }).processID],
      );
      return rows.length;
    }).toBe(1);
    await client.query("COMMIT");
    await deleted;
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
}
