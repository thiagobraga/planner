import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { apiApp, client, createUser, deleteUsers } from "./testUtils.js";

const app = apiApp();
let ownerId: string;
let strangerId: string;
let owner: ReturnType<typeof client>;
let stranger: ReturnType<typeof client>;

beforeAll(async () => {
  await connectRedis();
  const [a, b] = await Promise.all([createUser("personal-owner"), createUser("personal-stranger")]);
  ownerId = a.id;
  strangerId = b.id;
  await pool.query("INSERT INTO preferences (user_id) VALUES ($1), ($2)", [ownerId, strangerId]);
  owner = client(app, ownerId);
  stranger = client(app, strangerId);
});

afterAll(async () => {
  await deleteUsers(ownerId, strangerId);
  await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
});

const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

describe("habits", () => {
  it("manages a group and a habit through to deletion, hidden from other users", async () => {
    const group = await owner.post("/habit-groups").send({ name: "Morning" });
    expect(group.status).toBe(201);
    const groupId = group.body.id;
    expect((await owner.patch(`/habit-groups/${groupId}`).send({ name: "Dawn" })).body.name).toBe("Dawn");
    expect((await owner.patch(`/habit-groups/${groupId}/move`).send({ position: 0 })).status).toBe(200);
    expect(ids((await owner.get("/habit-groups")).body)).toEqual([groupId]);

    const habit = await owner.post("/habits").send({ name: "Exercise" });
    expect(habit.status).toBe(201);
    const habitId = habit.body.id;
    expect((await owner.patch(`/habits/${habitId}`).send({ name: "Run" })).body.name).toBe("Run");
    expect((await owner.patch(`/habits/${habitId}/move`).send({ parentId: null, groupId, position: 0 })).body.moved).toMatchObject([
      { id: habitId, groupId },
    ]);
    const done = await owner.put(`/habits/${habitId}/completions`).send({ date: "2026-07-19", isCompleted: true });
    expect(done.status).toBe(200);

    const listed = await owner.get("/habits");
    expect(ids(listed.body.habits)).toEqual([habitId]);
    expect(ids(listed.body.groups)).toEqual([groupId]);
    expect((await stranger.get("/habits")).body).toEqual({ habits: [], groups: [] });
    expect((await stranger.delete(`/habits/${habitId}`)).status).toBe(404);
    expect((await stranger.delete(`/habit-groups/${groupId}`)).status).toBe(404);

    expect((await owner.delete(`/habits/${habitId}`)).status).toBe(204);
    expect((await owner.delete(`/habit-groups/${groupId}`)).status).toBe(204);
    expect((await owner.get("/habits")).body).toEqual({ habits: [], groups: [] });
  });
});

describe("saved colors and preferences", () => {
  it("adds a color per user and rejects a bad or missing one", async () => {
    const added = await owner.post("/saved-colors").send({ color: "#c98079" });
    expect(added.status).toBe(201);
    expect(added.body).toEqual(["#c98079"]);
    expect((await owner.get("/saved-colors")).body).toEqual(["#c98079"]);
    expect((await stranger.get("/saved-colors")).body).toEqual([]);
    for (const body of [{ color: "nope" }, {}]) {
      const res = await owner.post("/saved-colors").send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("persists font, completed-task and collapsed-collection preferences", async () => {
    const changes = {
      font: "playpen",
      hideCompletedTasks: true,
      collapsedCollectionIds: ["11111111-1111-4111-8111-111111111111"],
    };
    expect((await owner.patch("/preferences").send(changes)).status).toBe(200);
    expect((await owner.get("/preferences")).body).toMatchObject(changes);
    expect((await stranger.get("/preferences")).body.font).not.toBe("playpen");
  });
});

describe("activity", () => {
  it("lists the caller's events, filtered by collection", async () => {
    const collection = (await owner.post("/collections").send({ name: "Logged", color: "#65788a" })).body.id;
    const task = (await owner.post("/tasks").send({ title: "Tracked", collectionId: collection })).body.id;
    const outside = (await owner.post("/tasks").send({ title: "Inbox task" })).body.id;

    const all = await owner.get("/activity");
    expect(all.status).toBe(200);
    expect(JSON.stringify(all.body)).toContain(outside);

    const filtered = JSON.stringify((await owner.get(`/activity?collection_id=${collection}`)).body);
    expect(filtered).toContain(task);
    expect(filtered).not.toContain(outside);
    expect((await stranger.get("/activity")).body.events).toEqual([]);
  });

  it("rejects a token id that is not a UUID", async () => {
    expect((await owner.get("/activity?token_id=abc")).status).toBe(400);
  });
});
