import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.hoisted(() => {
  for (const name of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_TOKEN_ENCRYPTION_KEY"]) {
    delete process.env[name];
    delete process.env[`${name}_FILE`];
  }
});

import app from "../../index.js";
import { connectRedis, redisClient, redisPubClient, redisSubClient } from "../../db/redis.js";
import { PUBLIC_BASE_URL } from "../../config.js";
import { deleteUserAccount } from "../../services/accountService.js";
import { buildCookieName, createSession } from "../../services/sessionService.js";
import { createTestUserWithCollection } from "../../test/fixtures.js";

describe("Google Calendar without Google settings (real PostgreSQL and Redis)", () => {
  let userId: string;
  let cookie: string;

  beforeAll(async () => {
    await connectRedis();
    ({ userId } = await createTestUserWithCollection());
    cookie = `${buildCookieName()}=${await createSession(userId)}`;
  });

  afterAll(async () => {
    await deleteUserAccount(userId);
    await Promise.all([redisClient.quit(), redisPubClient.quit(), redisSubClient.quit()]);
  });

  it("reports itself unavailable, refuses to connect and never calls Google", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const current = await request(app).get("/api/v1/calendar").set("Cookie", cookie);
    expect(current.body).toEqual({ available: false, connection: null });

    const csrf = (current.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith("planner_csrf="))!.split(";")[0];
    const connect = await request(app).post("/api/v1/calendar/connect")
      .set("Cookie", [cookie, csrf])
      .set("X-XSRF-TOKEN", decodeURIComponent(csrf.split("=")[1]).split(":")[0])
      .send({});
    expect(connect.status).toBe(503);
    expect(connect.body.error.code).toBe("CALENDAR_NOT_CONFIGURED");

    const callback = await request(app).get("/api/v1/calendar/google/callback?code=x&state=y").set("Cookie", cookie);
    expect(callback.headers.location).toBe(`${PUBLIC_BASE_URL}/settings/integrations?calendar=failed`);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
