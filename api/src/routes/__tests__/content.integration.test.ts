import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { apiApp, client, createUser, deleteUsers } from "./testUtils.js";

const app = apiApp();
let ownerId: string;
let guestId: string;
let guestEmail: string;
let owner: ReturnType<typeof client>;
let guest: ReturnType<typeof client>;

beforeAll(async () => {
  await connectRedis();
  const [a, b] = await Promise.all([createUser("content-owner"), createUser("content-guest")]);
  ownerId = a.id;
  guestId = b.id;
  guestEmail = b.email;
  owner = client(app, ownerId);
  guest = client(app, guestId);
});

afterAll(async () => {
  await deleteUsers(ownerId, guestId);
  await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
});

async function newCollection(name: string): Promise<string> {
  const res = await owner.post("/collections").send({ name, color: "#65788a" });
  expect(res.status).toBe(201);
  return res.body.id;
}

async function newTask(body: Record<string, unknown>): Promise<string> {
  const res = await owner.post("/tasks").send(body);
  expect(res.status).toBe(201);
  return res.body.id;
}

const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

describe("collections, sections and statuses", () => {
  it("creates, renames, lists, archives and deletes a collection", async () => {
    const id = await newCollection("Work");
    expect((await owner.patch(`/collections/${id}`).send({ name: "Renamed" })).body.name).toBe("Renamed");
    expect(ids((await owner.get("/collections")).body)).toContain(id);
    expect((await owner.post(`/collections/${id}/archive`).send({})).status).toBe(200);
    expect((await owner.delete(`/collections/${id}`)).status).toBe(200);
    expect(ids((await owner.get("/collections")).body)).not.toContain(id);
  });

  it("creates, renames, lists and deletes a section", async () => {
    const collection = await newCollection("Sections");
    const created = await owner.post(`/collections/${collection}/sections`).send({ name: "Todo" });
    expect(created.status).toBe(201);
    const id = created.body.id;
    expect((await owner.patch(`/sections/${id}`).send({ name: "Doing" })).body.name).toBe("Doing");
    expect(ids((await owner.get(`/collections/${collection}/sections`)).body)).toEqual([id]);
    expect((await owner.delete(`/sections/${id}`)).status).toBe(200);
    expect((await owner.get(`/collections/${collection}/sections`)).body).toEqual([]);
  });

  it("seeds statuses and labels, edits them and reassigns on delete", async () => {
    const collection = await newCollection("Board");
    const seeded = await owner.post(`/collections/${collection}/statuses/seed`).send({});
    expect(seeded.status).toBe(200);
    expect(seeded.body.length).toBeGreaterThan(1);
    expect((await owner.get("/labels")).body.length).toBeGreaterThan(0);

    const created = await owner.post(`/collections/${collection}/statuses`).send({ name: "Blocked" });
    expect(created.status).toBe(201);
    const blocked = created.body.id;
    expect((await owner.patch(`/statuses/${blocked}`).send({ name: "Waiting" })).body.name).toBe("Waiting");

    const completion = await owner.patch(`/collections/${collection}/completion-status`).send({ statusId: blocked });
    expect(completion.status).toBe(200);

    const task = await newTask({ title: "Stuck", collectionId: collection });
    const moved = await owner.patch(`/tasks/${task}/move`).send({
      parentTaskId: null, statusId: blocked, position: 0,
      scope: { kind: "status", collectionId: collection, statusId: blocked },
    });
    expect(moved.status).toBe(200);
    const target = seeded.body[0].id;
    expect((await owner.delete(`/statuses/${blocked}?reassignTo=${target}`)).status).toBe(200);
    expect((await owner.get(`/tasks/${task}`)).body.task.statusId).toBe(target);
    expect(ids((await owner.get(`/collections/${collection}/statuses`)).body)).not.toContain(blocked);
  });

  it("refuses to delete the last status with 409", async () => {
    const collection = await newCollection("One status");
    const statuses = (await owner.post(`/collections/${collection}/statuses/seed`).send({})).body;
    for (const status of statuses.slice(1)) {
      await owner.delete(`/statuses/${status.id}?reassignTo=${statuses[0].id}`);
    }
    const res = await owner.delete(`/statuses/${statuses[0].id}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
  });

  it("returns 404 seeding statuses on another user's collection and seeds nothing", async () => {
    const collection = await newCollection("Private board");
    const before = (await guest.get("/labels")).body;
    expect((await guest.post(`/collections/${collection}/statuses/seed`).send({})).status).toBe(404);
    expect((await guest.get("/labels")).body).toEqual(before);
  });
});

describe("tasks", () => {
  it("creates, updates, completes, reopens, moves and deletes a task", async () => {
    const collection = await newCollection("Tasks");
    const other = await newCollection("Elsewhere");
    const id = await newTask({ title: "Draft", collectionId: collection });

    expect((await owner.patch(`/tasks/${id}`).send({ title: "Final" })).body.title).toBe("Final");
    expect((await owner.post(`/tasks/${id}/complete`).send({})).status).toBe(200);
    expect((await owner.get(`/tasks/${id}`)).body.task.isCompleted).toBe(true);
    expect((await owner.post(`/tasks/${id}/reopen`).send({})).status).toBe(200);
    expect((await owner.get(`/tasks/${id}`)).body.task.isCompleted).toBe(false);
    expect((await owner.patch(`/tasks/${id}/reorder`).send({ position: 1000 })).status).toBe(200);
    const moved = await owner.patch(`/tasks/${id}/move`).send({
      parentTaskId: null, collectionId: other, position: 0, scope: { kind: "collection", collectionId: other },
    });
    expect(moved.status).toBe(200);
    expect((await owner.get(`/tasks/${id}`)).body.task.collectionId).toBe(other);
    expect((await owner.delete(`/tasks/${id}`)).status).toBe(200);
    expect((await owner.get(`/tasks/${id}`)).status).toBe(404);
  });

  it("reorganizes due dates and reports how many changed", async () => {
    const collection = await newCollection("Reorganize");
    const first = await newTask({ title: "A", collectionId: collection });
    const second = await newTask({ title: "B", collectionId: collection });
    const moves = [first, second].map((taskId) => ({ taskId, dueDate: "2030-03-14" }));

    const res = await owner.post("/tasks/reorganize").send({ moves });
    expect(res.status).toBe(200);
    expect(res.body.updated).toBe(2);
    expect((await owner.get(`/tasks/${first}`)).body.task.dueDate).toContain("2030-03-14");
  });

  it("does not let another user read, change or delete a task", async () => {
    const id = await newTask({ title: "Mine" });
    const attempts = [
      guest.get(`/tasks/${id}`),
      guest.patch(`/tasks/${id}`).send({ title: "Stolen" }),
      guest.post(`/tasks/${id}/complete`).send({}),
      guest.delete(`/tasks/${id}`),
      guest.get(`/tasks/${id}/comments`),
      guest.post(`/tasks/${id}/comments`).send({ body: "hi" }),
      guest.get(`/tasks/${id}/reminders`),
      guest.post("/tasks/reorganize").send({ moves: [{ taskId: id, dueDate: "2030-01-01" }] }),
    ];
    for (const res of await Promise.all(attempts)) expect([403, 404]).toContain(res.status);
    expect((await owner.get(`/tasks/${id}`)).body.task).toMatchObject({ title: "Mine", isCompleted: false, dueDate: null });
  });
});

describe("labels, filters and search", () => {
  it("creates, renames, lists and deletes a label", async () => {
    const created = await owner.post("/labels").send({ name: "urgent_x", color: "#c98079" });
    expect(created.status).toBe(201);
    const id = created.body.id;
    expect((await owner.patch(`/labels/${id}`).send({ name: "later_x" })).body.name).toBe("later_x");
    expect(ids((await owner.get("/labels")).body)).toContain(id);
    expect(ids((await guest.get("/labels")).body)).not.toContain(id);
    expect((await owner.delete(`/labels/${id}`)).status).toBe(200);
    expect(ids((await owner.get("/labels")).body)).not.toContain(id);
  });

  it("saves a filter, evaluates it, renames and deletes it", async () => {
    const task = await newTask({ title: "Top priority", priority: 1 });
    const created = await owner.post("/filters").send({ name: "P1", query: "p1" });
    expect(created.status).toBe(201);
    const id = created.body.id;
    const results = await owner.get(`/filters/${id}/results`);
    expect(results.status).toBe(200);
    expect(ids(results.body.tasks)).toContain(task);
    expect((await owner.patch(`/filters/${id}`).send({ name: "Urgent" })).body.name).toBe("Urgent");
    expect(ids((await owner.get("/filters")).body)).toContain(id);
    expect((await guest.get(`/filters/${id}/results`)).status).toBe(404);
    expect((await owner.delete(`/filters/${id}`)).status).toBe(200);
    expect(ids((await owner.get("/filters")).body)).not.toContain(id);
  });

  it("searches only the caller's tasks and accepts an empty query", async () => {
    const id = await newTask({ title: "zanzibar itinerary" });
    expect(JSON.stringify((await owner.get("/search?q=zanzibar")).body)).toContain(id);
    expect(JSON.stringify((await guest.get("/search?q=zanzibar")).body)).not.toContain(id);
    expect((await owner.get("/search")).status).toBe(200);
  });
});

describe("views", () => {
  it("serves the inbox and a collection board with labels and statuses", async () => {
    const collection = await newCollection("View");
    await owner.post(`/collections/${collection}/statuses/seed`).send({});
    const label = (await owner.post("/labels").send({ name: "view_label", color: "#c98079" })).body;
    const inboxTask = await newTask({ title: "In inbox" });
    const task = await newTask({ title: "On board", collectionId: collection, labelIds: [label.id] });

    const inbox = await owner.get("/views/inbox");
    expect(inbox.status).toBe(200);
    expect(ids(inbox.body.tasks)).toContain(inboxTask);

    const view = await owner.get(`/views/collection/${collection}`);
    expect(view.status).toBe(200);
    expect(view.body.tasks[0]).toMatchObject({ id: task, labels: [{ id: label.id }] });
    expect(view.body.statuses.length).toBeGreaterThan(0);
    expect(view.body.boardOrder).toBeDefined();

    expect((await guest.get(`/views/collection/${collection}`)).status).toBe(404);
  });

  it("serves a daily range and validates the column request", async () => {
    const res = await owner.get("/daily/2030-10-05/2030-10-11");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ from: "2030-10-05", to: "2030-10-11" });
    expect((await owner.get("/daily/2030-10-05/2030-10-11?columns=day&limits=migrate=20")).status).toBe(200);
    expect((await owner.get("/daily/2030-10-05/2030-10-11?columns=status")).status).toBe(400);
  });

  it("answers 400 with details for a daily range over 42 days", async () => {
    const res = await owner.get("/daily/2030-10-01/2030-12-01");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it.each(["2030-10-05/abc", "abc/2030-10-05", "2030-10-5/2030-10-11", "2030-10-05", "2030-10-05/2030-10-11/extra"])(
    "answers 404 for the daily path %s",
    async (path) => {
      expect((await owner.get(`/daily/${path}`)).status).toBe(404);
    },
  );
});

describe("comments and reminders", () => {
  it("adds, lists, edits and deletes a comment, only for its author", async () => {
    const task = await newTask({ title: "Discuss" });
    const created = await owner.post(`/tasks/${task}/comments`).send({ body: "Nice" });
    expect(created.status).toBe(201);
    const id = created.body.id;
    expect((await guest.patch(`/comments/${id}`).send({ body: "defaced" })).status).toBeGreaterThanOrEqual(403);
    expect((await guest.delete(`/comments/${id}`)).status).toBeGreaterThanOrEqual(403);
    expect((await owner.patch(`/comments/${id}`).send({ body: "Updated" })).status).toBe(200);
    expect((await owner.get(`/tasks/${task}/comments`)).body).toMatchObject([{ id, body: "Updated" }]);
    expect((await owner.delete(`/comments/${id}`)).status).toBe(200);
    expect((await owner.get(`/tasks/${task}/comments`)).body).toEqual([]);
  });

  it("adds, lists and deletes a reminder, only for its owner", async () => {
    const task = await newTask({ title: "Remember" });
    const created = await owner.post(`/tasks/${task}/reminders`).send({ remindAt: "2030-07-20T10:00:00Z" });
    expect(created.status).toBe(201);
    const id = created.body.id;
    expect(ids((await owner.get(`/tasks/${task}/reminders`)).body)).toEqual([id]);
    expect((await guest.delete(`/reminders/${id}`)).status).toBe(404);
    expect((await owner.delete(`/reminders/${id}`)).status).toBe(200);
    expect((await owner.get(`/tasks/${task}/reminders`)).body).toEqual([]);
  });
});

describe("collaboration", () => {
  it("invites, accepts, assigns and removes a collaborator", async () => {
    const collection = await newCollection("Shared");
    const task = await newTask({ title: "Shared task", collectionId: collection });
    expect((await guest.get(`/collections/${collection}/collaborators`)).status).toBe(404);

    const invited = await owner.post(`/collections/${collection}/invitations`).send({ email: guestEmail });
    expect(invited.status).toBe(201);
    expect((await guest.post("/invitations/accept").send({ token: invited.body.token })).status).toBe(200);

    expect(JSON.stringify((await owner.get(`/collections/${collection}/collaborators`)).body)).toContain(guestId);
    expect((await guest.get(`/views/collection/${collection}`)).status).toBe(200);
    expect((await owner.post(`/tasks/${task}/assign`).send({ assigneeUserId: guestId })).status).toBe(200);
    expect((await guest.delete(`/collections/${collection}/collaborators/${ownerId}`)).status).toBeGreaterThanOrEqual(403);

    expect((await owner.delete(`/collections/${collection}/collaborators/${guestId}`)).status).toBe(200);
    expect((await guest.get(`/views/collection/${collection}`)).status).toBe(404);
  });
});
