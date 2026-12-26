import { describe, expect, it } from "vitest";
import { listActivity, recordActivity } from "../activityService.js";
import { createLabel } from "../labelService.js";
import pool from "../../db/pool.js";
import { createReminder, deleteReminder, listRemindersForTask } from "../reminderService.js";
import { searchEntities } from "../searchService.js";
import { customFieldHarness } from "./customFieldHarness.js";

const h = customFieldHarness();
const owner = () => h.state.owner;
const addTask = (title: string) => h.addTask(owner().userId, owner().collectionId, title);

describe("searchEntities", () => {
  it("finds tasks, collections and labels the user can reach", async () => {
    await addTask("alpha task");
    await h.addCollection(owner().userId, "alpha collection");
    await createLabel(owner().userId, { name: "alpha_label", color: "#65788a" });

    const result = await searchEntities(owner().userId, "alpha");

    expect(result.tasks).toEqual([expect.objectContaining({ type: "task", text: "alpha task" })]);
    expect(result.collections).toEqual([expect.objectContaining({ type: "collection" })]);
    expect(result.labels).toEqual([expect.objectContaining({ type: "label" })]);
    await expect(searchEntities(h.state.stranger.userId, "alpha"))
      .resolves.toEqual({ tasks: [], collections: [], labels: [] });
  });

  it("treats LIKE characters literally and limits query length", async () => {
    await addTask("50%_off");
    await addTask("50 percent off");

    const result = await searchEntities(owner().userId, "50%_off");

    expect(result.tasks.map((t) => t.text)).toEqual(["50%_off"]);
    await expect(searchEntities(owner().userId, "5")).resolves.toEqual({ tasks: [], collections: [], labels: [] });
    await expect(searchEntities(owner().userId, "x".repeat(201))).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("reminders", () => {
  const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

  it("lists soonest first and keeps them private to their author and accessible tasks", async () => {
    const task = await addTask("Remind me");
    const later = await createReminder(task.id, owner().userId, inHours(2));
    const sooner = await createReminder(task.id, owner().userId, inHours(1));
    const { stranger, member } = h.state;

    expect((await listRemindersForTask(task.id, owner().userId)).map((r) => r.id)).toEqual([sooner.id, later.id]);
    await expect(createReminder(task.id, stranger.userId, inHours(1))).rejects.toMatchObject({ statusCode: 404 });
    await expect(listRemindersForTask(task.id, stranger.userId)).rejects.toMatchObject({ statusCode: 404 });
    await expect(deleteReminder(sooner.id, member.userId)).rejects.toMatchObject({ statusCode: 404 });
    await expect(deleteReminder(sooner.id, owner().userId)).resolves.toEqual({ success: true });
    await expect(createReminder(task.id, owner().userId, inHours(-1))).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("listActivity", () => {
  it("pages newest first and checks collection access", async () => {
    const task = await addTask("Busy");
    for (let i = 0; i < 50; i++) {
      await recordActivity(pool, {
        userId: owner().userId, collectionId: owner().collectionId,
        entityType: "task", entityId: task.id, eventType: "task_updated",
      });
    }
    const scope = { collectionId: owner().collectionId };

    const first = await listActivity(owner().userId, scope);
    const second = await listActivity(owner().userId, { ...scope, cursor: first.nextCursor! });

    expect(first.events).toHaveLength(50);
    const times = first.events.map((e) => new Date(e.createdAt).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(second.events.map((e) => e.eventType)).toEqual(["task_created"]);
    expect(second.nextCursor).toBeNull();
    await expect(listActivity(h.state.stranger.userId, scope)).rejects.toMatchObject({ statusCode: 404 });
  });
});
