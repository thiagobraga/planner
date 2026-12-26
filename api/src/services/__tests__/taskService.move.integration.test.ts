import { beforeEach, describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { createSection } from "../sectionService.js";
import { createStatus } from "../statusService.js";
import { moveTask, reorderTask } from "../taskService.js";
import { customFieldHarness } from "./customFieldHarness.js";
import { failNextTransactionOn } from "./failQuery.js";

const h = customFieldHarness();
const userId = () => h.state.owner.userId;
const home = () => h.state.owner.collectionId;
const DAY = "2026-07-18";
let other: string;

beforeEach(async () => {
  other = await h.addCollection(userId(), "Other");
});

type Input = Parameters<typeof moveTask>[2];
const move = (id: string, input: Partial<Input>) =>
  moveTask(id, userId(), { parentTaskId: null, scope: { kind: "collection", collectionId: home() }, position: 0, ...input });

async function add(title: string, extra: { parentId?: string; dueDate?: string | null; sectionId?: string } = {}) {
  const { id } = await h.addTask(userId(), home(), title);
  const parent = extra.parentId ? await row(extra.parentId) : null;
  await pool.query(
    "UPDATE tasks SET parent_task_id = $2, depth = $3, due_date = $4, section_id = $5 WHERE id = $1",
    [id, extra.parentId ?? null, parent ? parent.depth + 1 : 0, extra.dueDate ?? null, extra.sectionId ?? null],
  );
  return id;
}

async function row(id: string) {
  const { rows } = await pool.query(
    "SELECT *, due_date::text AS day FROM tasks WHERE id = $1",
    [id],
  );
  return rows[0];
}

const order = async () =>
  (await pool.query(
    "SELECT title FROM tasks WHERE collection_id = $1 AND parent_task_id IS NULL ORDER BY order_value",
    [home()],
  )).rows.map((r) => r.title);

const invalid = { code: "VALIDATION_ERROR", statusCode: 400 };

describe("moveTask validation and access", () => {
  it.each([
    ["a negative position", { position: -1 }],
    ["a fractional position", { position: 1.5 }],
    ["a malformed due date", { dueDate: "07/18/2026" }],
    ["an unknown scope kind", { scope: { kind: "week" } }],
    ["a day scope without a valid date", { scope: { kind: "day", dueDate: "nope" } }],
    ["a section scope without a section", { scope: { kind: "section" } }],
    ["a priority outside 1-4", { priority: 0 }],
  ])("rejects %s", async (_label, input) => {
    const id = await add("A");
    await expect(move(id, input as Partial<Input>)).rejects.toMatchObject(invalid);
  });

  it("does not let a stranger move a task or move one into or under what they cannot reach", async () => {
    const id = await add("Mine");
    const theirs = h.state.stranger.collectionId;
    const theirTask = await h.addTask(h.state.stranger.userId, theirs);

    await expect(moveTask(id, h.state.stranger.userId, {
      parentTaskId: null, scope: { kind: "collection", collectionId: home() }, position: 0,
    })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(move(id, { collectionId: theirs, scope: { kind: "collection", collectionId: theirs } })).rejects.toThrow();
    await expect(move(id, { parentTaskId: theirTask.id })).rejects.toThrow();
    expect(await row(id)).toMatchObject({ collection_id: home(), parent_task_id: null });
  });

  it("stops a member whose access was revoked from moving a task they created", async () => {
    const { member } = h.state;
    const task = await h.addTask(member.userId, home());
    await pool.query("DELETE FROM collaborators WHERE collection_id = $1 AND user_id = $2", [home(), member.userId]);

    await expect(moveTask(task.id, member.userId, {
      parentTaskId: null, scope: { kind: "collection", collectionId: home() }, position: 0,
    })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rejects own parent, own subtree and nesting past 5 levels", async () => {
    const chain = [await add("L1")];
    for (let level = 2; level <= 5; level++) chain.push(await add(`L${level}`, { parentId: chain.at(-1) }));
    const root = await add("Root");
    await add("Child", { parentId: root });

    await expect(move(chain[0], { parentTaskId: chain[0] })).rejects.toThrow();
    await expect(move(chain[0], { parentTaskId: chain[2] })).rejects.toMatchObject(invalid);
    await expect(move(root, { parentTaskId: chain[4] })).rejects.toMatchObject(invalid);
    expect((await row(root)).parent_task_id).toBeNull();
  });

  it("leaves the task unchanged when a statement fails partway", async () => {
    const id = await add("A");
    await add("B");
    await failNextTransactionOn(/SET order_value/);

    await expect(move(id, { position: 1, priority: 1 })).rejects.toThrow("injected failure");

    expect((await row(id)).priority).toBe(4);
    expect(await order()).toEqual(["A", "B"]);
  });
});

describe("ordering", () => {
  it("moves between siblings, clamps past the end and survives colliding order values", async () => {
    await add("A");
    await add("B");
    const c = await add("C");

    await move(c, { position: 1 });
    expect(await order()).toEqual(["A", "C", "B"]);
    await move(c, { position: 99 });
    expect(await order()).toEqual(["A", "B", "C"]);

    await pool.query("UPDATE tasks SET order_value = CASE title WHEN 'B' THEN 1 ELSE order_value END WHERE collection_id = $1", [home()]);
    await pool.query("UPDATE tasks SET order_value = 0 WHERE collection_id = $1 AND title = 'A'", [home()]);
    await move(c, { position: 1 });
    expect(await order()).toEqual(["A", "C", "B"]);
  });

  it("reorderTask places the task, clamping and validating the position", async () => {
    await add("A");
    await add("B");
    const c = await add("C");

    await reorderTask(c, userId(), 0);
    expect(await order()).toEqual(["C", "A", "B"]);
    await reorderTask(c, userId(), 99);
    expect(await order()).toEqual(["A", "B", "C"]);
    await expect(reorderTask(c, userId(), 1.5)).rejects.toMatchObject(invalid);
    await expect(reorderTask(c, userId(), -1)).rejects.toMatchObject(invalid);
    await expect(reorderTask(c, h.state.stranger.userId, 0)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("keeps a Daily drag out of the collection order and reports day positions", async () => {
    const a = await add("A", { dueDate: DAY });
    const b = await add("B", { dueDate: DAY });
    const c = await add("C", { dueDate: DAY });
    const day = { scope: { kind: "day" as const, dueDate: DAY } };

    for (const [id, position] of [[c, 0], [b, 1]] as const) {
      const result = await move(id, { ...day, position });
      const values = result.reordered.map((r) => r.orderValue);
      expect(result.moved[0].orderValue).toBe(result.reordered.find((r) => r.id === id)!.orderValue);
      expect(values).toEqual([...values].sort((x, y) => x - y));
    }

    const result = await move(a, { ...day, position: 1 });
    const positions = await pool.query(
      "SELECT task_id FROM task_order WHERE task_id = ANY($1::uuid[]) ORDER BY position",
      [[a, b, c]],
    );
    expect(positions.rows.map((r) => r.task_id)).toEqual([c, a, b]);
    expect(result.moved[0].id).toBe(a);
    expect(await order()).toEqual(["A", "B", "C"]);
  });
});

describe("sections, collections and subtrees", () => {
  const addSection = async (name: string) => (await createSection(home(), userId(), { name })).id;

  it("files into a section, keeps it on a plain reorder and moves subtasks along", async () => {
    const first = await addSection("First");
    const second = await addSection("Second");
    const root = await add("Root", { sectionId: first });
    const child = await add("Child", { parentId: root, sectionId: first });

    await move(root, {});
    expect((await row(root)).section_id).toBe(first);
    await move(root, { sectionId: second });
    expect((await row(child)).section_id).toBe(second);
    await move(root, { sectionId: first, scope: { kind: "section", sectionId: first } });
    expect((await row(child)).section_id).toBe(first);
  });

  it("carries the subtree across collections, keeping dates and dropping sections", async () => {
    const section = await addSection("First");
    const root = await add("Root", { sectionId: section, dueDate: DAY });
    const child = await add("Child", { parentId: root, sectionId: section, dueDate: DAY });

    await move(root, { collectionId: other, scope: { kind: "collection", collectionId: other } });

    for (const id of [root, child]) {
      expect(await row(id)).toMatchObject({ collection_id: other, section_id: null, day: DAY });
    }
  });

  it("promotes a dated subtask to a root of another collection", async () => {
    const parent = await add("Parent");
    const child = await add("Child", { parentId: parent, dueDate: DAY });

    await move(child, {
      collectionId: other, scope: { kind: "collection", collectionId: other }, position: Number.MAX_SAFE_INTEGER,
    });

    expect(await row(child)).toMatchObject({ collection_id: other, parent_task_id: null, depth: 0, day: DAY });
  });

  it("moves the whole subtree to another day", async () => {
    const root = await add("Root", { dueDate: DAY });
    const child = await add("Child", { parentId: root, dueDate: DAY });

    await move(root, { dueDate: "2026-07-20", scope: { kind: "day", dueDate: "2026-07-20" } });

    expect((await row(child)).day).toBe("2026-07-20");
  });

  it("shifts subtask depth on reparent and changes priority on the dragged task only", async () => {
    const target = await add("Target");
    const nested = await add("Nested", { parentId: target });
    const root = await add("Root");
    const child = await add("Child", { parentId: root });

    await move(root, { parentTaskId: nested, priority: 1 });

    expect(await row(root)).toMatchObject({ depth: 2, priority: 1, title: "Root" });
    expect(await row(child)).toMatchObject({ depth: 3, priority: 4 });
  });
});

describe("status and priority boards", () => {
  const addStatus = async (name: string, collectionId = home(), owner = userId()) =>
    (await createStatus(collectionId, owner, { name })).id;
  const toStatus = (id: string, statusId: string) =>
    move(id, { statusId, scope: { kind: "status", collectionId: home(), statusId } });

  it("moves into a status, completing only in the completion status", async () => {
    const done = await addStatus("Done");
    const doing = await addStatus("Doing");
    const id = await add("A");

    const moved = await toStatus(id, doing);
    expect(moved.moved[0]).toMatchObject({ statusId: doing, isCompleted: false });
    const completed = await toStatus(id, done);
    expect(completed.moved[0]).toMatchObject({ statusId: done, isCompleted: true });
    expect(await row(id)).toMatchObject({ previous_status_id: doing, is_completed: true });

    await move(id, { collectionId: other, scope: { kind: "collection", collectionId: other } });
    expect(await row(id)).toMatchObject({ status_id: null, previous_status_id: null });
  });

  it("rejects a foreign status or a scope that disagrees with the destination", async () => {
    const mine = await addStatus("Mine");
    const foreign = await addStatus("Foreign", h.state.stranger.collectionId, h.state.stranger.userId);
    const id = await add("A");

    await expect(toStatus(id, foreign)).rejects.toMatchObject(invalid);
    await expect(move(id, { statusId: mine, scope: { kind: "status", collectionId: home(), statusId: foreign } }))
      .rejects.toMatchObject(invalid);
    await expect(move(id, { priority: 2, scope: { kind: "priority", collectionId: home(), priority: 3 } }))
      .rejects.toMatchObject(invalid);
    expect(await row(id)).toMatchObject({ status_id: null, priority: 4 });
  });

  it("orders a priority column without changing collection order", async () => {
    await add("A");
    const b = await add("B");
    const before = (await row(b)).order_value;
    const column = { kind: "priority" as const, collectionId: home(), priority: 2 };

    const result = await move(b, { priority: 2, scope: column });
    await move(b, { scope: column });

    expect(result.moved[0]).toMatchObject({ priority: 2, orderValue: before });
    expect(await row(b)).toMatchObject({ priority: 2, order_value: before });
  });
});
