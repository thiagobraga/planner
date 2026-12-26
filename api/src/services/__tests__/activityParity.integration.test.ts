import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import * as habits from "../habitService.js";
import * as collections from "../collectionService.js";
import * as labels from "../labelService.js";
import * as statuses from "../statusService.js";

let userId: string;

interface Row {
  entity_type: string;
  entity_id: string;
  event_type: string;
  collection_id: string | null;
  title: string | null;
}

async function activity(): Promise<Row[]> {
  const result = await pool.query(
    `SELECT entity_type, entity_id, event_type, collection_id,
            COALESCE(after_data->>'title', before_data->>'title') AS title
     FROM activity_events WHERE user_id = $1 ORDER BY created_at, event_type`,
    [userId],
  );
  return result.rows as Row[];
}

const events = async () => (await activity()).map((r) => `${r.event_type}:${r.title}`);

beforeAll(connectRedis);
afterAll(async () => {
  await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
});
beforeEach(async () => {
  userId = randomUUID();
  await pool.query("INSERT INTO users (id, email, password_hash) VALUES ($1, $2, 'x')", [userId, `${userId}@example.com`]);
});
afterEach(async () => {
  await pool.query("DELETE FROM users WHERE id = $1", [userId]);
});

describe("habit activity", () => {
  it("records create, update, move, completion, archive and delete", async () => {
    const habit = await habits.createHabit(userId, { name: "Read" });
    await habits.updateHabit(userId, habit.id, { name: "Read more" });
    await habits.moveHabit(userId, habit.id, { parentId: null, groupId: null, position: 0 });
    await habits.toggleCompletion(userId, habit.id, "2026-12-01", true);
    await habits.toggleCompletion(userId, habit.id, "2026-12-01", false);
    await habits.archiveHabit(userId, habit.id);
    const other = await habits.createHabit(userId, { name: "Run" });
    await habits.deleteHabit(userId, other.id);

    expect(await events()).toEqual([
      "habit_created:Read",
      "habit_updated:Read more",
      "habit_moved:Read more",
      "habit_completed:Read more",
      "habit_uncompleted:Read more",
      "habit_archived:Read more",
      "habit_created:Run",
      "habit_deleted:Run",
    ]);
  });

  it("does not record a completion that changed nothing", async () => {
    const habit = await habits.createHabit(userId, { name: "Read" });
    await habits.toggleCompletion(userId, habit.id, "2026-12-01", true);
    await habits.toggleCompletion(userId, habit.id, "2026-12-01", true);
    await habits.toggleCompletion(userId, habit.id, "2026-12-02", false);

    expect(await events()).toEqual(["habit_created:Read", "habit_completed:Read"]);
  });

  it("records group create, update, move, archive and delete", async () => {
    const group = await habits.createGroup(userId, "Morning");
    await habits.updateGroup(userId, group.id, { name: "Dawn" });
    await habits.moveHabitGroup(userId, group.id, { position: 0 });
    await habits.archiveHabitGroup(userId, group.id);
    const other = await habits.createGroup(userId, "Night");
    await habits.deleteGroup(userId, other.id);

    expect(await events()).toEqual([
      "group_created:Morning",
      "group_updated:Dawn",
      "group_moved:Dawn",
      "group_archived:Dawn",
      "group_created:Night",
      "group_deleted:Night",
    ]);
  });
});

describe("collection activity", () => {
  it("records update, archive and a delete that survives the collection", async () => {
    const work = await collections.createCollection(userId, { name: "Work", color: "#c9483b" });
    await collections.updateCollection(work.id, userId, { name: "Job" });
    await collections.archiveCollection(work.id, userId);
    await collections.deleteCollection(work.id, userId);

    expect(await events()).toEqual([
      "collection_created:Work",
      "collection_updated:Job",
      "collection_archived:Job",
      "collection_deleted:Job",
    ]);
  });
});

describe("label activity", () => {
  it("records create, update and delete", async () => {
    const label = await labels.createLabel(userId, { name: "urgent", color: "#c9483b" });
    await labels.updateLabel(label.id, userId, { name: "later" });
    await labels.deleteLabel(label.id, userId);

    expect(await events()).toEqual(["label_created:urgent", "label_updated:later", "label_deleted:later"]);
  });
});

describe("status activity", () => {
  it("records create, update, completion change and delete on the collection", async () => {
    const work = await collections.createCollection(userId, { name: "Work", color: "#c9483b" });
    const todo = await statuses.createStatus(work.id, userId, { name: "Review" });
    const done = await statuses.createStatus(work.id, userId, { name: "Done" });
    await statuses.updateStatus(todo.id, userId, { name: "Next" });
    await statuses.setCollectionCompletionStatus(work.id, userId, done.id);
    await statuses.deleteStatus(todo.id, userId);

    const rows = (await activity()).filter((r) => r.entity_type === "status");
    expect(rows.map((r) => `${r.event_type}:${r.title}`)).toEqual([
      "status_created:Review",
      "status_created:Done",
      "status_updated:Next",
      "status_updated:Done",
      "status_deleted:Next",
    ]);
    expect(rows.every((r) => r.collection_id === work.id)).toBe(true);
  });
});
