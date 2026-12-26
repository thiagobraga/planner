import * as fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import pool from "../../db/pool.js";
import { createLabel } from "../labelService.js";
import { createSection } from "../sectionService.js";
import { completeTask, createTask, updateTask } from "../taskService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const userId = () => h.state.owner.userId;
const home = () => h.state.owner.collectionId;
const add = (input: Partial<Parameters<typeof createTask>[1]> = {}) =>
  createTask(userId(), { title: "Task", collectionId: home(), ...input });
const invalid = { code: "VALIDATION_ERROR", statusCode: 400 };
const label = async (owner: string, name: string) => (await createLabel(owner, { name, color: "#65788a" })).id;
const labelsOf = async (taskId: string) =>
  (await pool.query("SELECT label_id FROM task_labels WHERE task_id = $1", [taskId])).rows.map((r) => r.label_id);
const published = (id: string, eventType: string) =>
  vi.waitFor(() => expect(h.eventsFor(id)).toContainEqual(expect.objectContaining({ eventType })));

describe("task field validation", () => {
  const rejected = fc.oneof(
    fc.constant({ title: "" }),
    fc.string({ minLength: 501, maxLength: 600 }).map((title) => ({ title })),
    fc.integer().filter((n) => n < 1 || n > 4).map((priority) => ({ priority })),
    fc.double({ min: 1.01, max: 3.99, noNaN: true }).filter((n) => !Number.isInteger(n)).map((priority) => ({ priority })),
    fc.string().filter((s) => !["task", "note", "event"].includes(s)).map((type) => ({ type: type as "task" })),
  );

  it("rejects bad titles, priorities and types on create and update", async () => {
    const task = await add();

    await fc.assert(fc.asyncProperty(rejected, async (input) => {
      await expect(add(input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
      await expect(updateTask(task.id, userId(), input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }), { numRuns: 50 });

    const { rows } = await pool.query("SELECT title, priority, type FROM tasks WHERE collection_id = $1", [home()]);
    expect(rows).toEqual([{ title: "Task", priority: 4, type: "task" }]);
  });
});

describe("updateTask", () => {
  it("replaces, keeps and clears the label set", async () => {
    const first = await label(userId(), "first");
    const second = await label(userId(), "second");
    const task = await add({ labelIds: [first] });

    await updateTask(task.id, userId(), { labelIds: [second] });
    expect(await labelsOf(task.id)).toEqual([second]);
    await updateTask(task.id, userId(), { title: "Renamed" });
    expect(await labelsOf(task.id)).toEqual([second]);
    await updateTask(task.id, userId(), { labelIds: [] });
    expect(await labelsOf(task.id)).toEqual([]);
  });

  it("rejects another user's label and an unreachable collection", async () => {
    const theirs = await label(h.state.stranger.userId, "theirs");
    const task = await add();

    await expect(add({ labelIds: [theirs] })).rejects.toMatchObject(invalid);
    await expect(updateTask(task.id, userId(), { labelIds: [theirs] })).rejects.toMatchObject(invalid);
    await expect(add({ collectionId: h.state.stranger.collectionId })).rejects.toMatchObject(invalid);
    await expect(updateTask(task.id, h.state.stranger.userId, { title: "No" })).rejects.toMatchObject({ statusCode: 404 });
    expect(await labelsOf(task.id)).toEqual([]);
  });

  it("publishes the new type and stays silent when nothing changes", async () => {
    const task = await add();
    await published(task.id, "created");

    await updateTask(task.id, userId(), {});
    await updateTask(task.id, userId(), { type: "note" });

    await published(task.id, "updated");
    const updates = h.eventsFor(task.id).filter((e) => e.eventType === "updated");
    expect(updates).toHaveLength(1);
    expect(updates[0].payload).toMatchObject({ type: "note" });
  });

  it("shifts subtask depth on reparent and drops the section on a collection change", async () => {
    const section = await createSection(home(), userId(), { name: "Section" });
    const other = await h.addCollection(userId(), "Other");
    const parent = await add();
    const root = await add();
    const child = await add({ parentTaskId: root.id });
    const filed = await add();
    await pool.query("UPDATE tasks SET section_id = $2 WHERE id = $1", [filed.id, section.id]);

    await updateTask(root.id, userId(), { parentTaskId: parent.id });
    const { rows } = await pool.query("SELECT depth FROM tasks WHERE id = $1", [child.id]);
    expect(rows[0].depth).toBe(2);

    await expect(updateTask(filed.id, userId(), { collectionId: other }))
      .resolves.toMatchObject({ collectionId: other, sectionId: null });
  });
});

describe("completing a recurring task", () => {
  it("carries labels and type to the next instance and announces both", async () => {
    const tag = await label(userId(), "tag");
    const task = await add({
      type: "event", labelIds: [tag], dueDate: "2026-11-20", recurrenceRule: { type: "daily", interval: 1 },
    });

    await completeTask(task.id, userId(), new Date("2026-11-20T12:00:00Z"));

    const { rows } = await pool.query("SELECT id, type FROM tasks WHERE collection_id = $1 AND id <> $2", [home(), task.id]);
    expect(rows).toEqual([{ id: expect.any(String), type: "event" }]);
    expect(await labelsOf(rows[0].id)).toEqual([tag]);
    await published(task.id, "updated");
    await published(rows[0].id, "created");
  });
});
