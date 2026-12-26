import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { createSession, validateSession } from "../../services/sessionService.js";
import { apiApp, client, createUser, deleteUsers } from "./testUtils.js";

const app = apiApp();
let adminId: string;
let memberId: string;
let memberEmail: string;
let admin: ReturnType<typeof client>;
let member: ReturnType<typeof client>;

beforeAll(async () => {
  await connectRedis();
  const [a, b] = await Promise.all([createUser("admin-route"), createUser("admin-member")]);
  adminId = a.id;
  memberId = b.id;
  memberEmail = b.email;
  await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [adminId]);
  admin = client(app, adminId);
  member = client(app, memberId);
});

afterAll(async () => {
  await deleteUsers(adminId, memberId);
  await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
});

describe("admin routes", () => {
  it.each(["/admin/users", "/admin/stats/counts", "/admin/stats/health", "/admin/stats/auth"])(
    "forbids %s to a non-admin",
    async (path) => {
      const res = await member.get(path);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
    },
  );

  it("forbids a non-admin from disabling a user", async () => {
    expect((await member.post(`/admin/users/${adminId}/disable`).send({})).status).toBe(403);
  });

  it("searches users and pages them, ignoring a non-numeric limit", async () => {
    const found = await admin.get(`/admin/users?search=${encodeURIComponent(memberEmail)}&limit=5`);
    expect(found.status).toBe(200);
    expect(found.body).toMatchObject({ users: [{ id: memberId, email: memberEmail }], nextCursor: null });

    // Distinct whole seconds: the cursor keeps milliseconds only.
    const tag = `paging-${adminId}`;
    await pool.query(
      `UPDATE users SET display_name = $1,
       created_at = CASE WHEN id = $2 THEN '2020-01-02T00:00:00Z'::timestamptz ELSE '2020-01-01T00:00:00Z' END
       WHERE id IN ($2, $3)`,
      [tag, adminId, memberId],
    );
    const firstPage = await admin.get(`/admin/users?search=${tag}&limit=1`);
    expect(firstPage.body.users).toMatchObject([{ id: adminId }]);
    const cursor = encodeURIComponent(firstPage.body.nextCursor);
    const next = await admin.get(`/admin/users?search=${tag}&limit=1&cursor=${cursor}`);
    expect(next.body).toMatchObject({ users: [{ id: memberId }], nextCursor: null });

    expect((await admin.get("/admin/users?limit=lots")).status).toBe(200);
  });

  it("revokes sessions, disables and re-enables a user", async () => {
    const raw = await createSession(memberId);
    expect((await admin.post(`/admin/users/${memberId}/revoke-sessions`).send({})).body.activeSessions).toBe(0);
    expect(await validateSession(raw)).toBeNull();

    const disabled = await admin.post(`/admin/users/${memberId}/disable`).send({});
    expect(disabled.status).toBe(200);
    expect(disabled.body.disabledAt).toEqual(expect.any(String));
    const enabled = await admin.post(`/admin/users/${memberId}/enable`).send({});
    expect(enabled.body.disabledAt).toBeNull();
  });

  it("does not let an admin disable their own account", async () => {
    const res = await admin.post(`/admin/users/${adminId}/disable`).send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("CANNOT_DISABLE_SELF");
  });

  it("reports counts, system health and auth stats", async () => {
    expect((await admin.get("/admin/stats/counts")).body).toMatchObject({
      users: expect.any(Number),
      admins: expect.any(Number),
      tasks: expect.any(Number),
    });
    expect((await admin.get("/admin/stats/health")).body).toMatchObject({
      database: { status: "up" },
      redis: { status: "up" },
    });
    expect((await admin.get("/admin/stats/auth")).body).toMatchObject({ activeSessions: expect.any(Number) });
  });
});
