import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { createTestUserWithCollection } from "../../test/fixtures.js";
import { createLabel } from "../labelService.js";
import { createSection } from "../sectionService.js";
import { createStatus } from "../statusService.js";
import { createTask } from "../taskService.js";
import { getTaskDetail } from "../task/detail.js";

type Fixture = Awaited<ReturnType<typeof createTestUserWithCollection>>;

let owner: Fixture;

beforeAll(async () => {
  await connectRedis();
});

afterAll(async () => {
  await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
});

beforeEach(async () => {
  owner = await createTestUserWithCollection();
});

afterEach(async () => {
  await owner.cleanup();
});

describe("getTaskDetail (real PostgreSQL)", () => {
  it("returns collection metadata and status metadata without extra client lookups", async () => {
    const status = await createStatus(owner.collectionId, owner.userId, { name: "In progress", color: "#7ea2d6" });
    const task = await createTask(owner.userId, { title: "Ship fix", collectionId: owner.collectionId });
    await pool.query("UPDATE tasks SET status_id = $1 WHERE id = $2", [status.id, task.id]);

    const detail = await getTaskDetail(task.id, owner.userId);
    expect(detail.collection).toEqual({ id: owner.collectionId, name: "Fixture collection", color: "#c9483b" });
    expect(detail.status).toEqual({ id: status.id, name: "In progress", color: "#7ea2d6" });
  });

  it("returns null status and section when the task has neither", async () => {
    const task = await createTask(owner.userId, { title: "Unfiled task", collectionId: owner.collectionId });

    const detail = await getTaskDetail(task.id, owner.userId);
    expect(detail.collection).toEqual({ id: owner.collectionId, name: "Fixture collection", color: "#c9483b" });
    expect(detail.status).toBeNull();
    expect(detail.section).toBeNull();
    expect(detail.task).toMatchObject({
      dueTime: null,
      endTime: null,
      durationMinutes: null,
      deadlineTime: null,
      recurrenceRule: null,
      labels: [],
    });
  });

  it("returns the section, schedule, recurrence and labels of the open task only", async () => {
    const section = await createSection(owner.collectionId, owner.userId, { name: "Backlog" });
    const label = await createLabel(owner.userId, { name: "urgent", color: "#d9534f" });
    const recurrenceRule = { type: "weekly", interval: 1, weekdays: [1] };
    const task = await createTask(owner.userId, {
      title: "Weekly review",
      collectionId: owner.collectionId,
      sectionId: section.id,
      dueDate: "2026-12-21",
      dueTime: "09:30",
      durationMinutes: 45,
      deadlineDate: "2026-12-24",
      deadlineTime: "17:00",
      recurrenceRule,
      labelIds: [label.id],
    });
    await createTask(owner.userId, {
      title: "Labelled step",
      collectionId: owner.collectionId,
      parentTaskId: task.id,
      labelIds: [label.id],
    });

    const detail = await getTaskDetail(task.id, owner.userId);
    expect(detail.section).toEqual({ id: section.id, name: "Backlog" });
    expect(detail.task).toMatchObject({
      dueTime: "09:30",
      endTime: "10:15",
      durationMinutes: 45,
      deadlineTime: "17:00",
      recurrenceRule,
      labels: [{ id: label.id, name: "urgent", color: "#d9534f" }],
    });
    expect(detail.descendants).toHaveLength(1);
    expect(detail.descendants[0]).not.toHaveProperty("labels");
  });
});
