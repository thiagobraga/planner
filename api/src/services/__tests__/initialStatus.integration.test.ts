import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { redisClient } from "../../db/redis.js";
import { createCollection } from "../collectionService.js";
import { editTaskDocumentBlocks } from "../document/editBlocks.js";
import { batchCreateTasks } from "../task/batch.js";
import { completeTask, createTask, moveTask, updateTask } from "../taskService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const userId = () => h.state.owner.userId;
let work: string;
let home: string;

beforeAll(async () => { await redisClient.connect(); });
afterAll(async () => { await redisClient.quit(); });
beforeEach(async () => {
  await pool.query("INSERT INTO preferences (user_id) VALUES ($1)", [userId()]);
  work = (await createCollection(userId(), { name: "Work", color: "#c9483b" })).id;
  home = (await createCollection(userId(), { name: "Home", color: "#c9483b" })).id;
});

async function placeOf(taskId: string) {
  const { rows } = await pool.query(
    `SELECT s.name AS status, t.collection_id AS collection, p.name AS previous
     FROM tasks t
     LEFT JOIN task_statuses s ON s.id = t.status_id
     LEFT JOIN task_statuses p ON p.id = t.previous_status_id
     WHERE t.id = $1`,
    [taskId],
  );
  return rows[0];
}

const statusId = async (collectionId: string, name: string) =>
  (await pool.query("SELECT id FROM task_statuses WHERE collection_id = $1 AND name = $2", [collectionId, name])).rows[0].id as string;

describe("the status of a new task", () => {
  it.each(["task", "note", "event"] as const)("puts a new %s in the first open status", async (type) => {
    const task = await createTask(userId(), { title: "A", collectionId: work, type });
    expect(task.statusId).toBe(await statusId(work, "Backlog"));
  });

  it("skips the completion status when it comes first", async () => {
    await pool.query("UPDATE task_statuses SET order_value = -1 WHERE collection_id = $1 AND name = 'Completed'", [work]);
    const task = await createTask(userId(), { title: "A", collectionId: work });
    expect(await placeOf(task.id)).toMatchObject({ status: "Backlog" });
  });

  it("gives subtasks a status, alone or in a batch", async () => {
    const parent = await createTask(userId(), { title: "Parent", collectionId: work });
    const child = await createTask(userId(), { title: "Child", parentTaskId: parent.id });
    const { tasks } = await batchCreateTasks(userId(), {
      parentTaskId: parent.id,
      tasks: [{ title: "One" }, { title: "Two" }],
      idempotencyKey: randomUUID(),
    });
    for (const { id } of [child, ...tasks]) expect(await placeOf(id)).toMatchObject({ status: "Backlog" });
  });

  it("gives a status to a subtask created inside a document", async () => {
    const parent = await createTask(userId(), { title: "Parent", collectionId: work });
    await editTaskDocumentBlocks(parent.id, userId(), {
      baseRevision: 0,
      operation: { kind: "embed_subtask", title: "Embedded", blockId: randomUUID() },
    });
    const { rows } = await pool.query("SELECT id FROM tasks WHERE parent_task_id = $1", [parent.id]);
    expect(await placeOf(rows[0].id)).toMatchObject({ status: "Backlog" });
  });

  it("starts the next occurrence of a repeating task in the first open status", async () => {
    const task = await createTask(userId(), {
      title: "Weekly", collectionId: work, dueDate: "2026-12-01", recurrenceRule: { type: "weekly", interval: 1 },
    });
    await completeTask(task.id, userId());
    const { rows } = await pool.query("SELECT id FROM tasks WHERE collection_id = $1 AND NOT is_completed", [work]);
    expect(rows).toHaveLength(1);
    expect(await placeOf(rows[0].id)).toMatchObject({ status: "Backlog" });
    expect(await placeOf(task.id)).toMatchObject({ status: "Completed" });
  });
});

describe("the status of a task that changes collection", () => {
  async function doingWithSubtasks() {
    const parent = await createTask(userId(), { title: "Parent", collectionId: work });
    const open = await createTask(userId(), { title: "Open", parentTaskId: parent.id });
    const done = await createTask(userId(), { title: "Done", parentTaskId: parent.id });
    await completeTask(done.id, userId());
    const doing = await statusId(work, "Doing");
    await moveTask(parent.id, userId(), {
      parentTaskId: null, statusId: doing, scope: { kind: "status", collectionId: work, statusId: doing }, position: 0,
    });
    return { parent, open, done };
  }

  it("takes the first open status there, and completed subtasks the completion status", async () => {
    const { parent, open, done } = await doingWithSubtasks();
    await moveTask(parent.id, userId(), {
      parentTaskId: null, collectionId: home, scope: { kind: "collection", collectionId: home }, position: 0,
    });
    expect(await placeOf(parent.id)).toEqual({ status: "Backlog", collection: home, previous: null });
    expect(await placeOf(open.id)).toEqual({ status: "Backlog", collection: home, previous: null });
    expect(await placeOf(done.id)).toEqual({ status: "Completed", collection: home, previous: null });
  });

  it("keeps a completed task completed", async () => {
    const task = await createTask(userId(), { title: "A", collectionId: work });
    await completeTask(task.id, userId());
    const { moved } = await moveTask(task.id, userId(), {
      parentTaskId: null, collectionId: home, scope: { kind: "collection", collectionId: home }, position: 0,
    });
    expect(moved[0]).toMatchObject({ isCompleted: true });
    expect(await placeOf(task.id)).toMatchObject({ status: "Completed", collection: home });
  });

  it("follows the same rule when the collection or the parent is changed by an update", async () => {
    const byCollection = await createTask(userId(), { title: "A", collectionId: work });
    const byParent = await createTask(userId(), { title: "B", collectionId: work });
    const completed = await createTask(userId(), { title: "C", collectionId: work });
    await completeTask(completed.id, userId());
    const parent = await createTask(userId(), { title: "Parent", collectionId: home });

    await updateTask(byCollection.id, userId(), { collectionId: home });
    await updateTask(byParent.id, userId(), { parentTaskId: parent.id });
    await updateTask(completed.id, userId(), { collectionId: home });

    expect(await placeOf(byCollection.id)).toEqual({ status: "Backlog", collection: home, previous: null });
    expect(await placeOf(byParent.id)).toEqual({ status: "Backlog", collection: home, previous: null });
    expect(await placeOf(completed.id)).toEqual({ status: "Completed", collection: home, previous: null });
  });

  it("keeps its status when the update names the collection it is already in", async () => {
    const { parent } = await doingWithSubtasks();
    await updateTask(parent.id, userId(), { collectionId: work });
    expect(await placeOf(parent.id)).toMatchObject({ status: "Doing", collection: work });
  });
});

it("puts a task back in the first open status when its status is cleared", async () => {
  const task = await createTask(userId(), { title: "A", collectionId: work });
  const doing = await statusId(work, "Doing");
  const toStatus = (id: string | null) => moveTask(task.id, userId(), {
    parentTaskId: null, statusId: id, scope: { kind: "status", collectionId: work, statusId: id }, position: 0,
  });
  await toStatus(doing);
  await toStatus(null);
  expect(await placeOf(task.id)).toMatchObject({ status: "Backlog" });
});
