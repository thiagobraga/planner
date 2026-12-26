import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import app from "../../index.js";
import { createPersonalToken } from "../../services/apiTokenService.js";
import { createTestUserWithCollection } from "../../test/fixtures.js";
import type { ApiTokenScope } from "../../types/apiToken.js";

const API = "/api/v1";
type Person = Awaited<ReturnType<typeof createTestUserWithCollection>>;
let owner: Person;
let stranger: Person;
let auth: string;

async function bearer(userId: string, scopes: ApiTokenScope[] = ["read", "write"]) {
  return `Bearer ${(await createPersonalToken(userId, { name: "Agent", scopes, expiresInDays: 30 })).rawToken}`;
}
const call = (method: "get" | "post" | "patch" | "put" | "delete", path: string, token = auth) =>
  request(app)[method](`${API}${path}`).set("Authorization", token).set("Content-Type", "application/json");

async function createField(body: Record<string, unknown>) {
  const res = await call("post", "/custom-fields").send(body);
  expect(res.status).toBe(201);
  return res.body as { id: string };
}

async function createTask() {
  return (await call("post", "/tasks").send({ title: "Ship it", collectionId: owner.collectionId })).body.id as string;
}

beforeAll(connectRedis);
afterAll(async () => {
  await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
});
beforeEach(async () => {
  owner = await createTestUserWithCollection();
  stranger = await createTestUserWithCollection();
  auth = await bearer(owner.userId);
});
afterEach(async () => {
  await Promise.all([owner.cleanup(), stranger.cleanup()]);
});

describe("/custom-fields", () => {
  it("creates, lists, changes and deletes fields as bare objects", async () => {
    const pr = await createField({ name: "PR", icon: "pull-request", collectionId: owner.collectionId, linkTemplate: "https://github.com/a/b/pull/{value}" });
    expect(pr).toEqual({
      id: expect.any(String), userId: null, collectionId: owner.collectionId, name: "PR", icon: "pull-request", color: null,
      linkTemplate: "https://github.com/a/b/pull/{value}", createdAt: expect.any(String), updatedAt: expect.any(String),
    });
    const mine = await createField({ name: "pr" });
    const estimate = await createField({ name: "Estimate" });

    const ids = async (path: string) => (await call("get", path)).body.map((field: { id: string }) => field.id);
    expect((await ids("/custom-fields")).sort()).toEqual([pr.id, mine.id, estimate.id].sort());
    expect(await ids(`/custom-fields?collectionId=${owner.collectionId}`)).toEqual([estimate.id, pr.id]);

    const renamed = await call("patch", `/custom-fields/${pr.id}`).send({ name: "Pull request", linkTemplate: null });
    expect(renamed.status).toBe(200);
    expect(renamed.body).toMatchObject({ id: pr.id, name: "Pull request", linkTemplate: null });
    expect((await call("delete", `/custom-fields/${pr.id}`)).body).toEqual({ success: true });
    expect((await ids("/custom-fields")).sort()).toEqual([mine.id, estimate.id].sort());
  });

  it("answers with the error that fits", async () => {
    const field = await createField({ name: "PR" });
    const outsider = await bearer(stranger.userId);

    expect((await call("post", "/custom-fields").send({ name: "pr" })).status).toBe(409);
    expect((await call("post", "/custom-fields").send({ name: "X", linkTemplate: "javascript:{value}" })).status).toBe(400);
    expect((await call("post", "/custom-fields")).status).toBe(400);
    expect((await call("patch", `/custom-fields/${field.id}`, outsider).send({ name: "X" })).status).toBe(404);
    expect((await call("delete", `/custom-fields/${field.id}`, outsider)).status).toBe(404);
    expect((await call("get", `/custom-fields?collectionId=${owner.collectionId}`, outsider)).status).toBe(404);
    expect((await call("get", "/custom-fields?collectionId=a&collectionId=b")).status).toBe(404);
    expect((await request(app).get(`${API}/custom-fields`)).status).toBe(401);
  });

  it("lets a read-only token look but not touch", async () => {
    const field = await createField({ name: "PR" });
    const taskId = await createTask();
    const reader = await bearer(owner.userId, ["read"]);

    expect((await call("get", "/custom-fields", reader)).body).toHaveLength(1);
    expect((await call("post", "/custom-fields", reader).send({ name: "X" })).status).toBe(403);
    expect((await call("patch", `/custom-fields/${field.id}`, reader).send({ name: "X" })).status).toBe(403);
    expect((await call("delete", `/custom-fields/${field.id}`, reader)).status).toBe(403);
    expect((await call("put", `/tasks/${taskId}/fields/${field.id}`, reader).send({ value: "1" })).status).toBe(403);
    expect((await call("delete", `/tasks/${taskId}/fields/${field.id}`, reader)).status).toBe(403);
  });
});

describe("/tasks/:id/fields/:fieldId", () => {
  it("sets and clears a value, answering with the whole task", async () => {
    const field = await createField({ name: "Design", icon: "design" });
    const taskId = await createTask();

    const set = await call("put", `/tasks/${taskId}/fields/${field.id}`).send({ value: "Login screen", url: "https://design.penpot.app/#/view?page=1" });
    expect(set.status).toBe(200);
    expect(set.body).toMatchObject({
      id: taskId, title: "Ship it", labels: [],
      fields: [{ fieldId: field.id, userId: owner.userId, name: "Design", icon: "design", value: "Login screen", href: "https://design.penpot.app/#/view?page=1", display: "Login screen" }],
    });
    expect((await call("get", `/tasks/${taskId}`)).body.task.fields).toEqual(set.body.fields);

    const cleared = await call("delete", `/tasks/${taskId}/fields/${field.id}`);
    expect(cleared.status).toBe(200);
    expect(cleared.body).toMatchObject({ id: taskId, fields: [] });
  });

  it("refuses unsafe links, missing values and tasks or fields out of reach", async () => {
    const field = await createField({ name: "PR" });
    const taskId = await createTask();
    const path = `/tasks/${taskId}/fields/${field.id}`;

    for (const body of [{ value: "x", url: "javascript:alert(1)" }, { value: "x", url: "https://me:pw@x.example/" }, { value: "" }, {}, { value: 649 }]) {
      expect((await call("put", path).send(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await call("put", path)).status).toBe(400);
    expect((await call("put", path, await bearer(stranger.userId)).send({ value: "1" })).status).toBe(404);
    expect((await call("put", `/tasks/nope/fields/${field.id}`).send({ value: "1" })).status).toBe(404);
    expect((await call("put", `/tasks/${taskId}/fields/nope`).send({ value: "1" })).status).toBe(404);
    expect((await pool.query("SELECT 1 FROM task_field_values WHERE task_id = $1", [taskId])).rows).toHaveLength(0);
  });
});

describe("/tasks/:id/fields", () => {
  it("adds values, then changes and clears one of them, answering with the whole task", async () => {
    const field = await createField({ name: "PR" });
    const taskId = await createTask();
    const id = randomUUID();

    const first = await call("post", `/tasks/${taskId}/fields`).send({ id, fieldId: field.id, value: "688" });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ id: taskId, title: "Ship it", fields: [{ id, fieldId: field.id, value: "688" }] });
    const second = await call("post", `/tasks/${taskId}/fields`).send({ fieldId: field.id, value: "690" });
    expect(second.body.fields).toMatchObject([{ value: "688" }, { value: "690" }]);

    const changed = await call("patch", `/tasks/${taskId}/fields/values/${id}`).send({ value: "701", url: "https://x.example/701" });
    expect(changed.status).toBe(200);
    expect(changed.body.fields).toMatchObject([{ id, value: "701", href: "https://x.example/701" }, { value: "690" }]);
    const cleared = await call("delete", `/tasks/${taskId}/fields/values/${id}`);
    expect(cleared.status).toBe(200);
    expect(cleared.body.fields).toMatchObject([{ value: "690" }]);
  });

  it("refuses bad input, tasks and values out of reach, and changing several values by field", async () => {
    const field = await createField({ name: "PR" });
    const taskId = await createTask();
    const path = `/tasks/${taskId}/fields`;
    const { body } = await call("post", path).send({ fieldId: field.id, value: "688" });
    const valuePath = `${path}/values/${body.fields[0].id}`;

    for (const bad of [{ value: "x", url: "javascript:alert(1)" }, { value: "" }, {}, { value: 649 }]) {
      expect((await call("post", path).send({ fieldId: field.id, ...bad })).status, JSON.stringify(bad)).toBe(400);
      expect((await call("patch", valuePath).send(bad)).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await call("post", path).send({ id: "nope", fieldId: field.id, value: "1" })).status).toBe(400);
    expect((await call("post", path).send({ value: "1" })).status).toBe(404);
    expect((await call("post", path, await bearer(stranger.userId)).send({ fieldId: field.id, value: "1" })).status).toBe(404);
    expect((await call("patch", valuePath, await bearer(stranger.userId)).send({ value: "1" })).status).toBe(404);
    expect((await call("delete", valuePath, await bearer(stranger.userId))).status).toBe(404);
    expect((await call("delete", valuePath, await bearer(owner.userId, ["read"]))).status).toBe(403);

    await call("post", path).send({ fieldId: field.id, value: "690" });
    expect((await call("put", `${path}/${field.id}`).send({ value: "1" })).status).toBe(409);
    expect((await call("delete", `${path}/${field.id}`)).status).toBe(409);
    expect((await call("get", `/tasks/${taskId}`)).body.task.fields).toMatchObject([{ value: "688" }, { value: "690" }]);
  });
});
