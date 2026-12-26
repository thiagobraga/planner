import crypto from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const sentResetLinks = vi.hoisted(() => [] as string[]);

vi.mock("../../services/emailService.js", () => ({
  sendPasswordResetEmail: async (_email: string, link: string) => {
    sentResetLinks.push(link);
  },
}));

import pool from "../../db/pool.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import app from "../../index.js";

const AUTH = "/api/v1/auth";
const PASSWORD = "Zebra-Lantern-42-Quietly";
const emails: string[] = [];

function newEmail(): string {
  const email = `auth-route-${crypto.randomUUID()}@example.com`;
  emails.push(email);
  return email;
}

const post = (path: string, body: object) => request(app).post(`${AUTH}${path}`).send(body);
const cookiesOf = (res: request.Response) => (res.headers["set-cookie"] ?? []) as unknown as string[];

// Rate counters are keyed by client IP; loopback only ever comes from tests.
async function resetRateLimits(): Promise<void> {
  const keys = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].flatMap((ip) =>
    ["reg", "login", "reset"].map((kind) => `rl:${kind}:ip:${ip}`),
  );
  const accounts = emails.map((email) => `rl:acct:${crypto.createHash("sha256").update(email).digest("hex")}`);
  await redisClient.del([...keys, ...accounts]);
}

async function registerAndLogin(): Promise<{ email: string; session: string }> {
  const email = newEmail();
  await post("/register", { email, password: PASSWORD });
  const login = await post("/login", { email, password: PASSWORD });
  return { email, session: cookiesOf(login).find((c) => c.startsWith("planner_session="))!.split(";")[0]! };
}

function expectRateLimited(res: request.Response): void {
  expect(res.status).toBe(429);
  expect(res.body.error.code).toBe("RATE_LIMITED");
  expect(res.body.error.retryAfterSeconds).toBeGreaterThan(0);
  expect(res.headers["retry-after"]).toBe(String(res.body.error.retryAfterSeconds));
}

describe("auth routes through the real app (real PostgreSQL + Redis)", () => {
  beforeAll(async () => {
    await connectRedis();
  });

  beforeEach(resetRateLimits);

  afterAll(async () => {
    await resetRateLimits();
    await pool.query("DELETE FROM users WHERE email = ANY($1)", [emails]);
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });

  it("registers without creating a session and rejects a taken email", async () => {
    const email = newEmail();
    const res = await post("/register", { email, password: PASSWORD, displayName: "Alice" });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email, displayName: "Alice" });
    expect(cookiesOf(res).some((c) => c.startsWith("planner_session="))).toBe(false);
    expect((await post("/register", { email, password: PASSWORD })).status).toBe(409);
  });

  it("limits successful registrations only", async () => {
    const taken = newEmail();
    await post("/register", { email: taken, password: PASSWORD });
    for (let i = 0; i < 3; i++) await post("/register", { email: taken, password: PASSWORD });
    for (let i = 0; i < 2; i++) {
      expect((await post("/register", { email: newEmail(), password: PASSWORD })).status).toBe(201);
    }
    expectRateLimited(await post("/register", { email: newEmail(), password: PASSWORD }));
  });

  it("logs in with an HttpOnly Lax session cookie and no token in the body", async () => {
    const email = newEmail();
    await post("/register", { email, password: PASSWORD });
    const res = await post("/login", { email, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: expect.objectContaining({ email }) });
    const cookie = cookiesOf(res).find((c) => c.startsWith("planner_session="))!;
    expect(cookie).toContain("HttpOnly");
    // Lax, not Strict: Strict withholds the cookie on top-level navigation from
    // another origin, so arriving from a link renders the app logged out.
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Max-Age=");
  });

  it("answers 400 to a login without an email", async () => {
    expect((await post("/login", { password: PASSWORD })).status).toBe(400);
  });

  it("locks login after repeated failures", async () => {
    const email = newEmail();
    await post("/register", { email, password: PASSWORD });
    for (let i = 0; i < 10; i++) {
      expect((await post("/login", { email, password: "Wrong-Password-Value" })).status).toBe(401);
    }
    expectRateLimited(await post("/login", { email, password: PASSWORD }));
  }, 30_000);

  it("returns the signed-in user from /me", async () => {
    const { email, session } = await registerAndLogin();
    const res = await request(app).get(`${AUTH}/me`).set("Cookie", session);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
  });

  it("logout ends the session and clears both cookies", async () => {
    const { session } = await registerAndLogin();
    const res = await request(app).post(`${AUTH}/logout`).set("Cookie", session);

    expect(res.status).toBe(200);
    const cleared = cookiesOf(res).find((c) => c.startsWith("planner_session=;"))!;
    expect(cleared).toContain("HttpOnly");
    expect(cleared).toContain("Path=/");
    expect(cookiesOf(res).some((c) => c.startsWith("planner_csrf=;"))).toBe(true);
    expect((await request(app).get(`${AUTH}/me`).set("Cookie", session)).status).toBe(401);

    // The dead session, and no session at all, are already logged out.
    for (const cookie of [session, ""]) {
      const again = await request(app).post(`${AUTH}/logout`).set("Cookie", cookie);
      expect(again.status).toBe(200);
      expect(again.body).toEqual({ success: true });
    }
  });

  it("resets the password with the emailed token", async () => {
    const email = newEmail();
    await post("/register", { email, password: PASSWORD });
    expect((await post("/reset-password", { email })).status).toBe(200);
    const token = new URL(sentResetLinks.at(-1)!).searchParams.get("token")!;

    const newPassword = "Velvet-Harbor-97-Softly";
    expect((await post("/reset-password/confirm", { token, newPassword })).status).toBe(200);
    expect((await post("/login", { email, password: newPassword })).status).toBe(200);
    expect((await post("/login", { email, password: PASSWORD })).status).toBe(401);
    expect((await post("/reset-password/confirm", { token, newPassword })).status).toBe(400);
  });

  it("answers 400 to a reset confirmation without a token", async () => {
    expect((await post("/reset-password/confirm", { newPassword: PASSWORD })).status).toBe(400);
  });

  it("limits password reset requests and sends no email once limited", async () => {
    const email = newEmail();
    await post("/register", { email, password: PASSWORD });
    for (let i = 0; i < 5; i++) await post("/reset-password", { email });
    const sent = sentResetLinks.length;
    expectRateLimited(await post("/reset-password", { email }));
    expect(sentResetLinks).toHaveLength(sent);
  });
});
