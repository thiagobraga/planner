import type { PoolClient } from "pg";
import { beforeEach, describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { syncCompletionToStatus, syncStatusToCompletion } from "../completionSync.js";
import { createStatus } from "../statusService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
let done: string;
let backlog: string;
let doing: string;

beforeEach(async () => {
  const add = async (name: string) =>
    (await createStatus(h.state.owner.collectionId, h.state.owner.userId, { name })).id;
  done = await add("Done");
  backlog = await add("Backlog");
  doing = await add("Doing");
});

async function task(statusId: string, isCompleted = false, parentId: string | null = null) {
  const { id } = await h.addTask(h.state.owner.userId, h.state.owner.collectionId);
  await pool.query(
    "UPDATE tasks SET status_id = $2, is_completed = $3, parent_task_id = $4, depth = $5 WHERE id = $1",
    [id, statusId, isCompleted, parentId, parentId ? 2 : 1],
  );
  return id;
}

async function row(id: string) {
  const { rows } = await pool.query("SELECT status_id, previous_status_id, is_completed FROM tasks WHERE id = $1", [id]);
  return rows[0];
}

async function withClient<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  try {
    return await work(client);
  } finally {
    client.release();
  }
}

const scope = (taskId: string) => ({ taskId, userId: h.state.owner.userId, collectionId: h.state.owner.collectionId });
const fromStatus = (taskId: string, statusId: string | null) =>
  withClient((client) => syncCompletionToStatus(client, { ...scope(taskId), statusId }));
const fromCompletion = (taskId: string, isCompleted: boolean, includeDescendants = false) =>
  withClient((client) => syncStatusToCompletion(client, { ...scope(taskId), isCompleted, includeDescendants }));

describe("syncCompletionToStatus", () => {
  it("completes a task and its subtasks in the completion status, and records it", async () => {
    const parent = await task(done);
    const child = await task(doing, false, parent);

    await expect(fromStatus(parent, done)).resolves.toBe("completed");

    expect((await row(parent)).is_completed).toBe(true);
    expect((await row(child)).is_completed).toBe(true);
    expect((await h.activityFor(parent)).map((a) => a.event_type)).toContain("task_completed");
  });

  it("reopens a task in another status without touching its subtasks", async () => {
    const parent = await task(doing, true);
    const child = await task(done, true, parent);

    await expect(fromStatus(parent, doing)).resolves.toBe("reopened");

    expect((await row(parent)).is_completed).toBe(false);
    expect((await row(child)).is_completed).toBe(true);
    expect((await h.activityFor(parent)).map((a) => a.event_type)).toContain("task_reopened");
  });

  it("does nothing when already aligned or without a status", async () => {
    const finished = await task(done, true);
    const open = await task(doing);

    await expect(fromStatus(finished, done)).resolves.toBeNull();
    await expect(fromStatus(open, doing)).resolves.toBeNull();
    await expect(fromStatus(open, null)).resolves.toBeNull();
  });
});

describe("syncStatusToCompletion", () => {
  it("completing with subtasks moves all of them and reopening restores the previous status", async () => {
    const parent = await task(doing);
    const child = await task(backlog, false, parent);

    await fromCompletion(parent, true, true);
    expect(await row(parent)).toMatchObject({ status_id: done, previous_status_id: doing });
    expect(await row(child)).toMatchObject({ status_id: done, previous_status_id: backlog });

    await fromCompletion(parent, false);
    expect(await row(parent)).toMatchObject({ status_id: doing, previous_status_id: null });
  });

  it("completing without propagation moves only the requested task", async () => {
    const parent = await task(doing);
    const child = await task(backlog, false, parent);

    await fromCompletion(parent, true);

    expect((await row(parent)).status_id).toBe(done);
    expect((await row(child)).status_id).toBe(backlog);
  });

  it.each([["no previous status"], ["a previous status that is now the completion one"]])(
    "reopening with %s falls back to the first other status",
    async (label) => {
      const id = await task(done, true);
      if (label !== "no previous status") {
        await pool.query("UPDATE tasks SET previous_status_id = $2 WHERE id = $1", [id, done]);
      }

      await fromCompletion(id, false);

      expect((await row(id)).status_id).toBe(backlog);
    },
  );

  it("leaves the status alone for a missing task or a collection without a completion status", async () => {
    const id = await task(doing);
    await pool.query("UPDATE collections SET completion_status_id = NULL WHERE id = $1", [h.state.owner.collectionId]);

    await fromCompletion(id, true);
    await fromCompletion("00000000-0000-4000-8000-000000000009", true);

    expect((await row(id)).status_id).toBe(doing);
  });
});
