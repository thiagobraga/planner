import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import pool from "../pool.js";
import { completeTask, createTask, deleteTask, reorderTask, updateTask } from "../../services/taskService.js";
import { deleteCollection } from "../../services/collectionService.js";
import { createTestUserWithCollection } from "../../test/fixtures.js";

type Owner = Awaited<ReturnType<typeof createTestUserWithCollection>>;

let owner: Owner;
let stranger: Owner;
let connectionId: string;
let connectionIds: string[];

async function connect(userId: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO google_calendar_connections (id, user_id, google_sub, google_email, refresh_token_enc, scopes, status)
     VALUES ($1, $2, $3, 'owner@example.com', 'test-only', '{}', 'active') RETURNING id`,
    [randomUUID(), userId, `sub-${userId}`],
  );
  connectionIds.push(rows[0].id);
  return rows[0].id;
}

async function queued(connection = connectionId): Promise<Record<string, number>> {
  const { rows } = await pool.query<{ task_id: string; version: string }>(
    "SELECT task_id, version FROM google_calendar_queue WHERE connection_id = $1",
    [connection],
  );
  return Object.fromEntries(rows.map((row) => [row.task_id, Number(row.version)]));
}

async function drain(): Promise<void> {
  await pool.query("DELETE FROM google_calendar_queue WHERE connection_id = ANY($1::uuid[])", [connectionIds]);
}

async function link(taskId: string): Promise<void> {
  await pool.query(
    "INSERT INTO google_calendar_links (connection_id, task_id, google_event_id) VALUES ($1, $2, $3)",
    [connectionId, taskId, taskId.replaceAll("-", "")],
  );
}

describe("google calendar queue trigger (real PostgreSQL)", () => {
  beforeEach(async () => {
    connectionIds = [];
    owner = await createTestUserWithCollection();
    stranger = await createTestUserWithCollection();
    connectionId = await connect(owner.userId);
  });

  afterEach(async () => {
    await owner.cleanup();
    await stranger.cleanup();
    await drain();
  });

  it("queues a new task for the owner of its collection only", async () => {
    const mine = await createTask(owner.userId, { title: "Dentist", collectionId: owner.collectionId });
    const theirs = await createTask(stranger.userId, { title: "Theirs", collectionId: stranger.collectionId });

    expect(await queued()).toEqual({ [mine.id]: 1 });
    const { rows } = await pool.query("SELECT 1 FROM google_calendar_queue WHERE task_id = $1", [theirs.id]);
    expect(rows).toEqual([]);
  });

  it("raises the version and makes the task due again when it is edited while queued", async () => {
    const task = await createTask(owner.userId, { title: "Dentist", collectionId: owner.collectionId });
    await pool.query(
      "UPDATE google_calendar_queue SET attempts = 8, next_attempt_at = NOW() + INTERVAL '1 hour' WHERE task_id = $1",
      [task.id],
    );

    await updateTask(task.id, owner.userId, { title: "Doctor" });

    const { rows } = await pool.query(
      "SELECT version::int, attempts, next_attempt_at <= NOW() AS due FROM google_calendar_queue WHERE task_id = $1",
      [task.id],
    );
    expect(rows).toEqual([{ version: 2, attempts: 0, due: true }]);
  });

  it.each([
    ["title", { title: "Doctor" }],
    ["date", { dueDate: "2027-01-06" }],
    ["time", { dueTime: "10:30" }],
    ["time zone", { dueTime: "09:00", dueTimezone: "America/Sao_Paulo" }],
    ["duration", { durationMinutes: 45 }],
    ["repeat rule", { recurrenceRule: { type: "daily", interval: 1 } }],
    ["type", { type: "event" as const }],
  ])("queues a task again when its %s changes", async (_field, change) => {
    const task = await createTask(owner.userId, {
      title: "Dentist", collectionId: owner.collectionId, dueDate: "2027-01-05", dueTime: "09:00",
    });
    await drain();

    await updateTask(task.id, owner.userId, change);

    expect(Object.keys(await queued())).toEqual([task.id]);
  });

  it("ignores edits that Google never sees", async () => {
    const first = await createTask(owner.userId, { title: "First", collectionId: owner.collectionId });
    const second = await createTask(owner.userId, { title: "Second", collectionId: owner.collectionId });
    await drain();

    await reorderTask(second.id, owner.userId, 0);
    await updateTask(first.id, owner.userId, { description: "Private notes", priority: 1, deadlineDate: "2027-02-01" });
    await updateTask(first.id, owner.userId, { title: "First" });

    expect(await queued()).toEqual({});
  });

  it("queues both rows when an occurrence is completed", async () => {
    const task = await createTask(owner.userId, {
      title: "Water plants", collectionId: owner.collectionId, dueDate: "2027-01-05",
      recurrenceRule: { type: "daily", interval: 1 },
    });
    await drain();

    await completeTask(task.id, owner.userId);

    const { rows } = await pool.query<{ id: string }>("SELECT id FROM tasks WHERE collection_id = $1", [owner.collectionId]);
    expect(rows).toHaveLength(2);
    expect(Object.keys(await queued()).sort()).toEqual(rows.map((row) => row.id).sort());
  });

  it("queues a task for both owners when it moves to another owner's collection", async () => {
    const strangerConnection = await connect(stranger.userId);
    const task = await createTask(owner.userId, { title: "Handed over", collectionId: owner.collectionId });
    await drain();

    await pool.query("UPDATE tasks SET collection_id = $1 WHERE id = $2", [stranger.collectionId, task.id]);

    expect(Object.keys(await queued())).toEqual([task.id]);
    expect(Object.keys(await queued(strangerConnection))).toEqual([task.id]);
  });

  it("keeps queueing a task for a connection that already sent it, wherever it lives", async () => {
    const task = await createTask(owner.userId, { title: "Handed over", collectionId: owner.collectionId });
    await link(task.id);
    await pool.query("UPDATE tasks SET collection_id = $1 WHERE id = $2", [stranger.collectionId, task.id]);
    await drain();

    await pool.query("UPDATE tasks SET title = 'Renamed' WHERE id = $1", [task.id]);

    expect(Object.keys(await queued())).toEqual([task.id]);
  });

  it("queues every task of a deleted subtree", async () => {
    const parent = await createTask(owner.userId, { title: "Trip", collectionId: owner.collectionId });
    const child = await createTask(owner.userId, { title: "Flight", collectionId: owner.collectionId, parentTaskId: parent.id });
    await drain();

    await deleteTask(parent.id, owner.userId);

    expect(Object.keys(await queued()).sort()).toEqual([parent.id, child.id].sort());
  });

  it("queues sent and still queued tasks when their collection is deleted", async () => {
    const sent = await createTask(owner.userId, { title: "Sent", collectionId: owner.collectionId });
    await drain();
    await link(sent.id);
    const waiting = await createTask(owner.userId, { title: "Waiting", collectionId: owner.collectionId });

    await deleteCollection(owner.collectionId, owner.userId);

    expect(await queued()).toEqual({ [sent.id]: 1, [waiting.id]: 2 });
  });

  it("does not stop a user with an active connection from being deleted", async () => {
    const task = await createTask(owner.userId, { title: "Dentist", collectionId: owner.collectionId });
    await link(task.id);

    await pool.query("DELETE FROM users WHERE id = $1", [owner.userId]);

    const { rows } = await pool.query("SELECT 1 FROM google_calendar_connections WHERE id = $1", [connectionId]);
    expect(rows).toEqual([]);
  });

  it("adds nothing for a user without a connection", async () => {
    const task = await createTask(stranger.userId, { title: "Theirs", collectionId: stranger.collectionId });
    await updateTask(task.id, stranger.userId, { title: "Renamed" });
    await deleteTask(task.id, stranger.userId);

    const { rows } = await pool.query("SELECT 1 FROM google_calendar_queue WHERE task_id = $1", [task.id]);
    expect(rows).toEqual([]);
  });
});
