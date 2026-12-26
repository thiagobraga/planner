import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { createCustomField } from "../customFieldService.js";
import { changeTaskFieldValue, setTaskFields } from "../customField/values.js";
import { MAX_VALUES_PER_FIELD, validateFieldValue } from "../customField/validate.js";
import { completeTask, updateTask } from "../taskService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const { state } = h;
const NOT_FOUND = { code: "NOT_FOUND", statusCode: 404 };
const INVALID = { code: "VALIDATION_ERROR", statusCode: 400 };
const CONFLICT = { code: "CONFLICT", statusCode: 409 };

const input = (value: string, url?: string) => validateFieldValue({ value, url });
const add = (taskId: string, fieldId: string, value: string, url?: string, userId = state.owner.userId) =>
  setTaskFields(taskId, userId, [{ kind: "add", fieldId, values: [input(value, url)] }]);
const replace = (taskId: string, fieldId: string, ...values: string[]) =>
  setTaskFields(taskId, state.owner.userId, [{ kind: "replace", fieldId, values: values.map((value) => input(value)) }]);
const valuesOf = (task: { fields: { value: string }[] }) => task.fields.map((field) => field.value);

const shared = (name: string) => createCustomField(state.owner.userId, { name, collectionId: state.owner.collectionId });
async function taskWith(...values: string[]) {
  const pr = await shared("PR");
  const { id } = await h.addTask(state.owner.userId, state.owner.collectionId);
  for (const value of values) await add(id, pr.id, value);
  const task = await setTaskFields(id, state.owner.userId, []);
  return { id, pr, fields: task.fields };
}

describe("several values of one field", () => {
  it("keeps every added value, by field name and then in the order they were added", async () => {
    const { id, pr } = await taskWith("690", "688");
    const branch = await shared("Branch");
    await add(id, branch.id, "feat/x");
    const task = await add(id, pr.id, "Design", "https://x.example/1");

    expect(task.fields).toMatchObject([
      { fieldId: branch.id, value: "feat/x" },
      { fieldId: pr.id, value: "690" },
      { fieldId: pr.id, value: "688" },
      { fieldId: pr.id, value: "Design", url: "https://x.example/1" },
    ]);
    expect(new Set(task.fields.map((field) => field.id)).size).toBe(4);
    await expect.poll(() => h.eventsFor(id).at(-1)?.payload).toMatchObject({ fields: [{}, {}, {}, { value: "Design" }] });
    expect((await h.activityFor(id)).at(-1).after_data.customFields).toEqual([{ name: "PR", value: "Design" }]);
  });

  it("ignores a value it already has, unless its link is another one", async () => {
    const { id, pr } = await taskWith("688");
    expect(valuesOf(await add(id, pr.id, "688"))).toEqual(["688"]);
    expect(valuesOf(await add(id, pr.id, "688", "https://x.example/"))).toEqual(["688", "688"]);
    expect(await h.activityFor(id)).toHaveLength(3);
  });

  it("keeps both values two people add at once", async () => {
    const { id, pr } = await taskWith();
    await Promise.all([add(id, pr.id, "688"), add(id, pr.id, "690", undefined, state.member.userId)]);
    expect(valuesOf(await setTaskFields(id, state.owner.userId, [])).sort()).toEqual(["688", "690"]);
  });

  it("uses the id it is given once, so a repeated request adds nothing", async () => {
    const { id, pr } = await taskWith();
    const valueId = randomUUID();
    const send = (value: string) => setTaskFields(id, state.owner.userId, [{ kind: "add", fieldId: pr.id, values: [{ id: valueId, ...input(value) }] }]);
    expect((await send("688")).fields).toMatchObject([{ id: valueId, value: "688" }]);
    await changeTaskFieldValue(id, state.owner.userId, valueId, input("690"));
    expect((await send("688")).fields).toMatchObject([{ id: valueId, value: "690" }]);
  });

  it("stops at the limit for one field", async () => {
    const { id, pr } = await taskWith();
    const full = Array.from({ length: MAX_VALUES_PER_FIELD }, (_, n) => String(n));
    expect(valuesOf(await replace(id, pr.id, ...full))).toEqual(full);
    await expect(add(id, pr.id, "one more")).rejects.toMatchObject(INVALID);
    await expect(replace(id, pr.id, ...full, "one more")).rejects.toMatchObject(INVALID);
  });

  it("replaces them all, keeping the ones that stay, and clears them with none", async () => {
    const { id, pr, fields } = await taskWith("688", "690");
    const replaced = await replace(id, pr.id, "690", "701", "702", "701");
    expect(valuesOf(replaced).sort()).toEqual(["690", "701", "702"]);
    expect(replaced.fields.find((field) => field.value === "690")!.id).toBe(fields[1].id);

    expect(valuesOf(await replace(id, pr.id, "702"))).toEqual(["702"]);
    expect(valuesOf(await replace(id, pr.id))).toEqual([]);
  });

  it("refuses to replace or clear by field when that would erase several values", async () => {
    const { id, pr } = await taskWith("688", "690");
    for (const values of [[input("701")], []]) {
      await expect(setTaskFields(id, state.owner.userId, [{ kind: "replace", fieldId: pr.id, values, onlyIfSingle: true }])).rejects.toMatchObject(CONFLICT);
    }
    expect(valuesOf(await setTaskFields(id, state.owner.userId, []))).toEqual(["688", "690"]);
  });
});

describe("one value among several", () => {
  it("changes and clears only that value", async () => {
    const { id, fields } = await taskWith("688", "690");
    const { userId } = state.owner;
    const changed = await changeTaskFieldValue(id, userId, fields[0].id, input("701", "https://x.example/701"));
    expect(changed.fields).toMatchObject([{ id: fields[0].id, value: "701", url: "https://x.example/701" }, { id: fields[1].id, value: "690", url: null }]);
    expect(valuesOf(await changeTaskFieldValue(id, userId, fields[0].id, null))).toEqual(["690"]);
    expect(valuesOf(await changeTaskFieldValue(id, userId, fields[0].id, null)), "a repeated clear").toEqual(["690"]);
    expect((await h.activityFor(id)).slice(-2).map((entry) => entry.after_data.customFields)).toEqual([[{ name: "PR", value: "701" }], [{ name: "PR", value: null }]]);
  });

  it("refuses to turn it into a copy of another one", async () => {
    const { id, fields } = await taskWith("688", "690");
    await expect(changeTaskFieldValue(id, state.owner.userId, fields[0].id, input("690"))).rejects.toMatchObject(INVALID);
  });

  it("is not found once cleared, through another task, or by someone who may not change it", async () => {
    const { owner, member, stranger } = state;
    const { id, fields: [value] } = await taskWith("688");
    const other = await h.addTask(owner.userId, owner.collectionId);
    await expect(changeTaskFieldValue(other.id, owner.userId, value.id, input("1"))).rejects.toMatchObject(NOT_FOUND);
    await expect(changeTaskFieldValue(id, stranger.userId, value.id, null)).rejects.toMatchObject(NOT_FOUND);
    await expect(changeTaskFieldValue(id, owner.userId, "nope", input("1"))).rejects.toMatchObject(NOT_FOUND);

    const personal = await createCustomField(owner.userId, { name: "Estimate" });
    const estimate = (await add(id, personal.id, "3d")).fields.find((field) => field.fieldId === personal.id)!;
    await expect(changeTaskFieldValue(id, member.userId, estimate.id, input("1d"))).rejects.toMatchObject(NOT_FOUND);
    await expect(changeTaskFieldValue(id, member.userId, estimate.id, null)).rejects.toMatchObject(NOT_FOUND);

    await changeTaskFieldValue(id, owner.userId, value.id, null);
    await expect(changeTaskFieldValue(id, owner.userId, value.id, input("1"))).rejects.toMatchObject(NOT_FOUND);
    expect(valuesOf(await setTaskFields(id, owner.userId, []))).toEqual(["3d"]);
  });
});

describe("several values over a task's life", () => {
  it("copies them in order to the next occurrence, each with an id of its own", async () => {
    const { id, fields } = await taskWith("690", "688", "701");
    await pool.query("UPDATE tasks SET due_date = '2026-12-01', recurrence_rule = $2 WHERE id = $1", [id, JSON.stringify({ type: "daily", interval: 1 })]);
    await completeTask(id, state.owner.userId);
    const { rows: [next] } = await pool.query<{ id: string }>("SELECT id FROM tasks WHERE collection_id = $1 AND NOT is_completed", [state.owner.collectionId]);

    const copied = await setTaskFields(next.id, state.owner.userId, []);
    expect(valuesOf(copied)).toEqual(["690", "688", "701"]);
    expect(copied.fields.map((field) => field.id)).not.toEqual(expect.arrayContaining([fields[0].id]));
  });

  it("keeps them when the task moves, where the field it brought still takes more", async () => {
    const { id, pr } = await taskWith("688", "690");
    const { userId } = state.owner;
    await updateTask(id, userId, { collectionId: await h.addCollection(userId, "Elsewhere") });
    expect(valuesOf(await add(id, pr.id, "701"))).toEqual(["688", "690", "701"]);
  });
});
