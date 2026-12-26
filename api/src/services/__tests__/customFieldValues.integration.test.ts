import type { PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { removeCollaborator } from "../collaborationService.js";
import { attachFields } from "../customField/attach.js";
import { createCustomField, deleteCustomField, updateCustomField } from "../customFieldService.js";
import { setTaskFields } from "../customField/values.js";
import { validateFieldValue } from "../customField/validate.js";
import { completeTask, createTask, updateTask } from "../taskService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const { state } = h;
const NOT_FOUND = { code: "NOT_FOUND", statusCode: 404 };
const INVALID = { code: "VALIDATION_ERROR", statusCode: 400 };

const set = (taskId: string, userId: string, fieldId: string, value: string, url?: string) =>
  setTaskFields(taskId, userId, [validateFieldValue(fieldId, { value, url })]);
const clear = (taskId: string, userId: string, fieldId: string) =>
  setTaskFields(taskId, userId, [{ fieldId, value: null, url: null }]);

async function stored(taskId: string) {
  const { rows } = await pool.query<{ name: string; value: string }>(
    "SELECT f.name, v.value FROM task_field_values v JOIN custom_fields f ON f.id = v.field_id WHERE v.task_id = $1 ORDER BY f.name",
    [taskId],
  );
  return Object.fromEntries(rows.map(({ name, value }) => [name, value]));
}

const shared = (name: string, linkTemplate: string | null = null) =>
  createCustomField(state.owner.userId, { name, collectionId: state.owner.collectionId, linkTemplate });
const sharedTask = () => h.addTask(state.owner.userId, state.owner.collectionId);

describe("setting a task's custom fields", () => {
  it("returns the whole task with the chip resolved, ordered by name, and tells everyone on the task", async () => {
    const { owner, member } = state;
    const pr = await shared("PR", "https://github.com/a/b/pull/{value}");
    const design = await shared("Design");
    const task = await sharedTask();

    await set(task.id, owner.userId, pr.id, " 649 ");
    const result = await set(task.id, member.userId, design.id, "Login screen", "https://design.penpot.app/#/view?page=1");

    expect(result).toMatchObject({ id: task.id, title: "Ship it", labels: [] });
    expect(result.fields).toEqual([
      { fieldId: design.id, userId: null, collectionId: owner.collectionId, name: "Design", icon: "link", color: null, value: "Login screen", url: "https://design.penpot.app/#/view?page=1", href: "https://design.penpot.app/#/view?page=1", display: "Login screen" },
      { fieldId: pr.id, userId: null, collectionId: owner.collectionId, name: "PR", icon: "link", color: null, value: "649", url: null, href: "https://github.com/a/b/pull/649", display: "649" },
    ]);
    await expect.poll(() => h.eventsFor(task.id).filter((e) => e.eventType === "updated")).toHaveLength(2);
    expect(h.eventsFor(task.id).at(-1)).toMatchObject({ entityType: "task", userId: member.userId, collectionId: owner.collectionId, payload: { title: "Ship it", fields: [{ name: "Design" }, { name: "PR" }] } });
    expect((await h.activityFor(task.id)).at(-1)).toMatchObject({
      event_type: "task_updated",
      user_id: member.userId,
      after_data: { title: "Ship it", fields: ["customFields"], customFields: [{ name: "Design", value: "Login screen" }] },
    });
  });

  it("gives every value the color of its field", async () => {
    const { owner } = state;
    const pr = await createCustomField(owner.userId, { name: "PR", color: "#7dbfb2" });
    const branch = await createCustomField(owner.userId, { name: "Branch" });
    const task = await sharedTask();
    await set(task.id, owner.userId, pr.id, "649");
    await set(task.id, owner.userId, branch.id, "feat/x");
    expect((await attachFields([{ id: task.id }]))[0].fields).toMatchObject([{ name: "Branch", color: null }, { name: "PR", color: "#7dbfb2" }]);

    await updateCustomField(pr.id, owner.userId, { color: "#c98079" });
    expect((await attachFields([{ id: task.id }]))[0].fields).toMatchObject([{ name: "Branch", color: null }, { name: "PR", color: "#c98079" }]);
  });

  it("replaces a value together with its link, and clears it", async () => {
    const { owner } = state;
    const design = await shared("Design");
    const task = await sharedTask();
    await set(task.id, owner.userId, design.id, "Login", "https://x.example/login");

    expect((await set(task.id, owner.userId, design.id, "Signup")).fields).toMatchObject([{ value: "Signup", url: null, href: null }]);
    expect((await clear(task.id, owner.userId, design.id)).fields).toEqual([]);
    expect(await stored(task.id)).toEqual({});
  });

  it("does nothing the second time the same value is set or cleared", async () => {
    const { owner } = state;
    const pr = await shared("PR");
    const task = await sharedTask();
    const first = await set(task.id, owner.userId, pr.id, "649");
    expect(await set(task.id, owner.userId, pr.id, "649")).toEqual(first);
    await clear(task.id, owner.userId, pr.id);
    expect((await clear(task.id, owner.userId, pr.id)).fields).toEqual([]);

    expect((await h.activityFor(task.id)).map((a) => a.event_type)).toEqual(["task_created", "task_updated", "task_updated"]);
  });

  it.each([
    ["a script link", { value: "x", url: "javascript:alert(1)" }],
    ["a link with credentials", { value: "x", url: "https://me:pw@x.example/" }],
    ["a link that is not an address", { value: "x", url: "" }],
    ["a long link", { value: "x", url: `https://x.example/${"a".repeat(2048)}` }],
    ["an empty value", { value: "  " }],
    ["a missing value", {}],
    ["a long value", { value: "x".repeat(501) }],
    ["a value with a line break", { value: "a\nb" }],
  ])("refuses %s", (_what, input) => {
    expect(() => validateFieldValue("id", input)).toThrow(expect.objectContaining(INVALID));
  });

  it("keeps both values when two people set different fields at once, and the last event carries both", async () => {
    const { owner, member } = state;
    const [pr, branch] = [await shared("PR"), await shared("Branch")];
    const task = await sharedTask();

    await Promise.all([set(task.id, owner.userId, pr.id, "649"), set(task.id, member.userId, branch.id, "feat/x")]);

    expect(await stored(task.id)).toEqual({ Branch: "feat/x", PR: "649" });
    await expect.poll(() => h.eventsFor(task.id).filter((e) => e.eventType === "updated")).toHaveLength(2);
    const sizes = h.eventsFor(task.id).filter((e) => e.eventType === "updated").map((e) => (e.payload as { fields: unknown[] }).fields.length);
    expect(sizes.sort()).toEqual([1, 2]);
  });
});

describe("who may set a custom field", () => {
  it("needs access to the task and to the field", async () => {
    const { owner, stranger } = state;
    const pr = await shared("PR");
    const task = await sharedTask();
    const foreign = await createCustomField(stranger.userId, { name: "Mine" });
    const foreignTask = await h.addTask(stranger.userId, stranger.collectionId);

    await expect(set(task.id, stranger.userId, pr.id, "1")).rejects.toMatchObject(NOT_FOUND);
    await expect(set(task.id, stranger.userId, foreign.id, "1")).rejects.toMatchObject(NOT_FOUND);
    await expect(set(task.id, owner.userId, foreign.id, "1")).rejects.toMatchObject(NOT_FOUND);
    await expect(set(foreignTask.id, owner.userId, pr.id, "1")).rejects.toMatchObject(NOT_FOUND);
    await expect(set("nope", owner.userId, pr.id, "1")).rejects.toMatchObject(NOT_FOUND);
    await expect(set(task.id, owner.userId, "nope", "1")).rejects.toMatchObject(NOT_FOUND);
    expect(await stored(task.id)).toEqual({});
  });

  it("shows a personal field to the other members, who cannot change or clear it", async () => {
    const { owner, member } = state;
    const estimate = await createCustomField(owner.userId, { name: "Estimate" });
    const pr = await shared("PR");
    const task = await sharedTask();
    await set(task.id, owner.userId, estimate.id, "3 days");

    await expect(set(task.id, member.userId, estimate.id, "1 day")).rejects.toMatchObject(NOT_FOUND);
    await expect(clear(task.id, member.userId, estimate.id)).rejects.toMatchObject(NOT_FOUND);
    expect((await set(task.id, member.userId, pr.id, "649")).fields).toMatchObject([
      { name: "Estimate", value: "3 days", userId: owner.userId },
      { name: "PR", value: "649" },
    ]);
  });

  it("offers only the caller's own fields and those of the task's collection", async () => {
    const { owner } = state;
    const pr = await shared("PR");
    const elsewhere = await h.addTask(owner.userId, await h.addCollection(owner.userId, "Elsewhere"));

    await expect(set(elsewhere.id, owner.userId, pr.id, "649")).rejects.toMatchObject(INVALID);
    expect(await stored(elsewhere.id)).toEqual({});
  });

  it("keeps a moved task's values and their field, editable by whoever still reaches the field", async () => {
    const { owner, member } = state;
    const pr = await shared("PR");
    const task = await sharedTask();
    await set(task.id, owner.userId, pr.id, "649");
    const elsewhere = await h.addCollection(member.userId, "Elsewhere");
    await h.share(elsewhere, owner.userId);

    const moved = await updateTask(task.id, owner.userId, { collectionId: elsewhere });
    expect(moved.fields).toMatchObject([{ fieldId: pr.id, collectionId: owner.collectionId, value: "649" }]);
    expect((await set(task.id, member.userId, pr.id, "650")).fields).toMatchObject([{ fieldId: pr.id, value: "650" }]);

    await clear(task.id, owner.userId, pr.id);
    await expect(set(task.id, owner.userId, pr.id, "651")).rejects.toMatchObject(INVALID);
  });

  it("writes none of several changes when one is refused", async () => {
    const { owner } = state;
    const pr = await shared("PR");
    const task = await sharedTask();
    const other = await createCustomField(owner.userId, { name: "Other", collectionId: await h.addCollection(owner.userId, "Elsewhere") });

    await expect(setTaskFields(task.id, owner.userId, [
      validateFieldValue(pr.id, { value: "649" }),
      validateFieldValue(other.id, { value: "x" }),
    ])).rejects.toMatchObject(INVALID);
    expect(await stored(task.id)).toEqual({});
  });
});

describe("custom field values over a task's life", () => {
  it("copies them to the next occurrence of a repeating task", async () => {
    const { owner } = state;
    const pr = await shared("PR");
    const design = await shared("Design");
    const task = await sharedTask();
    await pool.query("UPDATE tasks SET due_date = '2026-12-01', recurrence_rule = $2 WHERE id = $1", [task.id, JSON.stringify({ type: "daily", interval: 1 })]);
    await set(task.id, owner.userId, pr.id, "649");
    await set(task.id, owner.userId, design.id, "Login", "https://x.example/login");

    const done = await completeTask(task.id, owner.userId);
    const next = (await pool.query<{ id: string }>("SELECT id FROM tasks WHERE collection_id = $1 AND NOT is_completed", [owner.collectionId])).rows[0].id;

    expect(done.fields).toMatchObject([{ name: "Design" }, { name: "PR" }]);
    await expect.poll(() => h.eventsFor(next)).toHaveLength(1);
    expect(h.eventsFor(next)[0]).toMatchObject({
      eventType: "created",
      payload: { fields: [{ name: "Design", value: "Login", url: "https://x.example/login" }, { name: "PR", value: "649" }] },
    });
  });

  it("goes away with its field", async () => {
    const { owner } = state;
    const pr = await shared("PR");
    const task = await sharedTask();
    await set(task.id, owner.userId, pr.id, "649");

    await deleteCustomField(pr.id, owner.userId);
    expect(await stored(task.id)).toEqual({});
  });
});

describe("removing a collaborator", () => {
  it("leaves their chips in the collection, out of their hands", async () => {
    const { owner, member } = state;
    const field = await createCustomField(member.userId, { name: "Spec", color: "#7dbfb2", linkTemplate: "https://docs.example.com/{value}" });
    const task = await h.addTask(owner.userId, owner.collectionId);
    await setTaskFields(task.id, member.userId, [validateFieldValue(field.id, { value: "login" })]);

    await removeCollaborator(owner.collectionId, member.userId, owner.userId);
    await updateCustomField(field.id, member.userId, { name: "Changed", color: "#d56b64", linkTemplate: "https://evil.example/{value}" });

    const [{ fields }] = await attachFields([{ id: task.id }]);
    expect(fields).toMatchObject([{ name: "Spec", color: "#7dbfb2", collectionId: owner.collectionId, href: "https://docs.example.com/login" }]);
    expect((await setTaskFields(task.id, owner.userId, [{ fieldId: fields[0].fieldId, value: null, url: null }])).fields).toEqual([]);
  });

  it("stops their moved tasks from following the collection's fields", async () => {
    const { owner, member } = state;
    const field = await createCustomField(owner.userId, { name: "PR", collectionId: owner.collectionId });
    const task = await h.addTask(member.userId, owner.collectionId);
    await setTaskFields(task.id, member.userId, [validateFieldValue(field.id, { value: "649" })]);
    await updateTask(task.id, member.userId, { collectionId: member.collectionId });

    await removeCollaborator(owner.collectionId, member.userId, owner.userId);
    await updateCustomField(field.id, owner.userId, { name: "Secret", linkTemplate: "https://git.internal.example/{value}" });

    const [{ fields }] = await attachFields([{ id: task.id }]);
    expect(fields).toMatchObject([{ name: "PR", value: "649", collectionId: member.collectionId, href: null }]);
  });
});

it("completes a repeating task while one of its fields is being deleted", async () => {
  const { owner } = state;
  const field = await createCustomField(owner.userId, { name: "PR" });
  const task = await createTask(owner.userId, {
    title: "Weekly", collectionId: owner.collectionId, dueDate: "2026-12-01", recurrenceRule: { type: "weekly", interval: 1 },
  });
  await setTaskFields(task.id, owner.userId, [validateFieldValue(field.id, { value: "649" })]);
  const deleter = await pool.connect();
  try {
    await deleter.query("BEGIN");
    await deleter.query("DELETE FROM custom_fields WHERE id = $1", [field.id]);
    const completing = completeTask(task.id, owner.userId, new Date("2026-12-01T12:00:00Z"));
    await expect.poll(async () => (await pool.query(
      "SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))",
      [(deleter as PoolClient & { processID: number }).processID],
    )).rowCount).toBeGreaterThan(0);
    await deleter.query("COMMIT");
    expect((await completing).isCompleted).toBe(true);
  } finally {
    await deleter.query("ROLLBACK");
    deleter.release();
  }
});
