import { describe, expect, it, vi } from "vitest";
import pool from "../../db/pool.js";
import {
  createStatus,
  deleteStatus,
  ensureCollectionStatuses,
  listStatuses,
  setCollectionCompletionStatus,
  updateStatus,
} from "../statusService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const owner = () => h.state.owner;

async function task(isCompleted = false, statusId: string | null = null) {
  const { id } = await h.addTask(owner().userId, owner().collectionId);
  await pool.query("UPDATE tasks SET is_completed = $2, status_id = $3 WHERE id = $1", [id, isCompleted, statusId]);
  return id;
}

async function taskRow(id: string) {
  const { rows } = await pool.query<{ status_id: string | null; is_completed: boolean }>(
    "SELECT status_id, is_completed FROM tasks WHERE id = $1",
    [id],
  );
  return rows[0];
}

async function completionStatusId() {
  const { rows } = await pool.query<{ completion_status_id: string | null }>(
    "SELECT completion_status_id FROM collections WHERE id = $1",
    [owner().collectionId],
  );
  return rows[0].completion_status_id;
}

const add = (name: string) => createStatus(owner().collectionId, owner().userId, { name });
const list = () => listStatuses(owner().collectionId, owner().userId);
const ensure = () => ensureCollectionStatuses(owner().collectionId, owner().userId);
const expectEvent = (statusId: string, eventType: string) =>
  vi.waitFor(() => expect(h.eventsFor(statusId)).toContainEqual(expect.objectContaining({
    entityType: "status", eventType, collectionId: owner().collectionId,
  })));

describe("statusService access", () => {
  it("lets a collaborator read and hides the collection from a stranger", async () => {
    const status = await add("Todo");
    const { collectionId } = owner();
    const { member, stranger } = h.state;

    await expect(listStatuses(collectionId, member.userId)).resolves.toHaveLength(1);
    const notFound = { code: "NOT_FOUND", statusCode: 404 };
    await expect(listStatuses(collectionId, stranger.userId)).rejects.toMatchObject(notFound);
    await expect(createStatus(collectionId, stranger.userId, { name: "No" })).rejects.toMatchObject(notFound);
    await expect(setCollectionCompletionStatus(collectionId, stranger.userId, status.id)).rejects.toMatchObject(notFound);
    await expect(updateStatus(status.id, stranger.userId, { name: "No" })).rejects.toMatchObject({ statusCode: 404 });
    await expect(deleteStatus(status.id, stranger.userId)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("ensureCollectionStatuses", () => {
  it("seeds four defaults once and files status-less tasks by completion", async () => {
    const open = await task();
    const done = await task(true);

    const statuses = await ensure();

    expect(statuses).toHaveLength(4);
    expect(await completionStatusId()).toBe(statuses[3].id);
    expect((await taskRow(open)).status_id).toBe(statuses[0].id);
    expect((await taskRow(done)).status_id).toBe(statuses[3].id);
    await expectEvent(statuses[3].id, "created");
    await expect(ensure()).resolves.toHaveLength(4);
  });

  it("files later tasks by the completion mapping even when that status is ordered first", async () => {
    const done = await add("Done");
    const backlog = await add("Backlog");
    const open = await task();
    const finished = await task(true);

    await expect(ensure()).resolves.toHaveLength(2);

    expect((await taskRow(open)).status_id).toBe(backlog.id);
    expect((await taskRow(finished)).status_id).toBe(done.id);
  });

  it("leaves open tasks unfiled when only the completion status exists", async () => {
    await add("Done");
    const open = await task();

    await ensure();

    expect((await taskRow(open)).status_id).toBeNull();
  });

  it("rejects statuses without a completion mapping instead of guessing", async () => {
    await add("Backlog");
    await pool.query("UPDATE collections SET completion_status_id = NULL WHERE id = $1", [owner().collectionId]);

    await expect(ensure()).rejects.toThrow("has statuses but no completion status");
    expect(await completionStatusId()).toBeNull();
  });
});

describe("createStatus and updateStatus", () => {
  it("appends, makes the first status the completion one and validates input", async () => {
    const first = await add("First");
    const second = await add("Second");

    expect(second.orderValue).toBeGreaterThan(first.orderValue);
    expect(await completionStatusId()).toBe(first.id);
    await expectEvent(second.id, "created");
    for (const input of [{ name: "" }, { name: "Review", color: "not-a-color" }]) {
      await expect(createStatus(owner().collectionId, owner().userId, input))
        .rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
  });

  it("refuses a name the collection already has, on create and on rename", async () => {
    await add("Todo");
    const other = await add("Other");
    const duplicate = { code: "VALIDATION_ERROR", statusCode: 400, details: [expect.objectContaining({ field: "name" })] };

    await expect(add("todo")).rejects.toMatchObject(duplicate);
    await expect(updateStatus(other.id, owner().userId, { name: "TODO" })).rejects.toMatchObject(duplicate);
    expect((await list()).map((s) => s.name)).toEqual(["Todo", "Other"]);
  });

  it("renames and reorders", async () => {
    const first = await add("First");
    const second = await add("Second");

    await updateStatus(second.id, owner().userId, { name: "Renamed", position: 0 });

    expect((await list()).map((s) => [s.id, s.name])).toEqual([[second.id, "Renamed"], [first.id, "First"]]);
    await expectEvent(second.id, "updated");
    await expect(updateStatus(second.id, owner().userId, { position: -1 }))
      .rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("saves stage rules only for destinations in the same collection", async () => {
    const first = await add("First");
    const second = await add("Second");
    const foreign = await createStatus(h.state.stranger.collectionId, h.state.stranger.userId, { name: "Foreign" });
    const rules = { nextStatusMode: "custom", nextStatusId: second.id, acceptStatusId: second.id } as const;

    await expect(updateStatus(first.id, owner().userId, rules)).resolves.toMatchObject(rules);

    const invalid = { code: "VALIDATION_ERROR", statusCode: 400 };
    await expect(updateStatus(first.id, owner().userId, { acceptStatusId: foreign.id })).rejects.toMatchObject(invalid);
    await expect(updateStatus(second.id, owner().userId, { nextStatusMode: "custom" })).rejects.toMatchObject(invalid);
  });
});

describe("setCollectionCompletionStatus", () => {
  it("reopens tasks in the former completion status and completes tasks in the new one", async () => {
    const former = await add("Former");
    const next = await add("Next");
    const inFormer = await task(true, former.id);
    const inNext = await task(false, next.id);

    await expect(setCollectionCompletionStatus(owner().collectionId, owner().userId, next.id))
      .resolves.toEqual({ completionStatusId: next.id });

    expect((await taskRow(inFormer)).is_completed).toBe(false);
    expect((await taskRow(inNext)).is_completed).toBe(true);
    await expectEvent(next.id, "updated");
  });

  it("rejects a status from another collection", async () => {
    const status = await add("Done");
    const foreign = await createStatus(h.state.stranger.collectionId, h.state.stranger.userId, { name: "Foreign" });

    await expect(setCollectionCompletionStatus(owner().collectionId, owner().userId, foreign.id))
      .rejects.toMatchObject({ code: "VALIDATION_ERROR", statusCode: 400 });
    expect(await completionStatusId()).toBe(status.id);
  });
});

describe("deleteStatus", () => {
  it("moves tasks to the chosen status and clears routes to the deleted one", async () => {
    await add("Done");
    const doomed = await add("Doomed");
    const target = await add("Target");
    await updateStatus(target.id, owner().userId, { nextStatusMode: "custom", nextStatusId: doomed.id });
    const moved = await task(false, doomed.id);

    await expect(deleteStatus(doomed.id, owner().userId, { reassignToStatusId: target.id }))
      .resolves.toEqual({ success: true });

    expect((await taskRow(moved)).status_id).toBe(target.id);
    expect((await list()).find((s) => s.id === target.id)).toMatchObject({ nextStatusId: null });
    await expectEvent(doomed.id, "deleted");
    await expectEvent(target.id, "updated");
  });

  it("keeps tasks on a surviving status when two deletions race", async () => {
    await add("Done");
    const a = await add("A");
    const b = await add("B");
    const id = await task(false, a.id);

    const results = await Promise.allSettled([
      deleteStatus(a.id, owner().userId, { reassignToStatusId: b.id }),
      deleteStatus(b.id, owner().userId, { reassignToStatusId: a.id }),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const remaining = (await list()).map((s) => s.id);
    expect(remaining).toHaveLength(2);
    expect(remaining).toContain((await taskRow(id)).status_id);
  });

  it("requires a valid reassignment for the completion status, then moves the pointer", async () => {
    const done = await add("Done");
    await expect(deleteStatus(done.id, owner().userId)).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });

    const other = await add("Other");
    const foreign = await createStatus(h.state.stranger.collectionId, h.state.stranger.userId, { name: "Foreign" });
    for (const options of [{}, { reassignToStatusId: done.id }, { reassignToStatusId: foreign.id }]) {
      await expect(deleteStatus(done.id, owner().userId, options))
        .rejects.toMatchObject({ code: "VALIDATION_ERROR", statusCode: 400 });
    }

    await deleteStatus(done.id, owner().userId, { reassignToStatusId: other.id });
    expect(await completionStatusId()).toBe(other.id);
  });
});
