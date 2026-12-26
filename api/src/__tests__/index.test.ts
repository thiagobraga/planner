import { afterEach, describe, it, expect, vi } from "vitest";
import request from "supertest";
import type { Request, Response, NextFunction } from "express";

vi.mock("redis", () => ({
  createClient: vi.fn().mockReturnValue({
    connect: vi.fn().mockResolvedValue(undefined),
    on: vi.fn(),
    subscribe: vi.fn(),
    psubscribe: vi.fn(),
    isReady: false,
  }),
}));

vi.mock("../config.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../config.js")>(),
  IS_PRODUCTION: true,
}));

vi.mock("../services/syncService.js", () => ({
  attachSyncServer: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  authMiddleware: vi.fn((req: Request, res: Response, next: NextFunction) => {
    req.userId = "test-user";
    req.sessionId = 1;
    res.setHeader("X-Test-Client-Ip", req.ip ?? "");
    next();
  }),
}));

vi.mock("../services/labelService.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../services/labelService.js")>(),
  listLabels: vi.fn().mockResolvedValue([]),
}));

import { redisClient } from "../db/redis.js";
import { listLabels } from "../services/labelService.js";
import app, { createShutdownHandler, httpServer, start } from "../index.js";

describe("Express app setup", () => {
  it("GET /api/v1/health returns { status: 'ok' }", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("GET /api/v1/version returns the build version with no auth required", async () => {
    const res = await request(app).get("/api/v1/version");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ current: expect.any(String), latest: expect.any(String) });
  });

  it("answers unknown routes with a structured 404 and no stack trace", async () => {
    const res = await request(app).get("/api/v1/nonexistent");
    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({ code: "NOT_FOUND", message: expect.any(String) });
    expect(res.text).not.toContain("at ");
  });

  it("turns a thrown error into a 500 that hides its cause", async () => {
    vi.mocked(listLabels).mockRejectedValueOnce(new Error("secret database detail"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(app).get("/api/v1/labels");
    log.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
    expect(res.text).not.toContain("secret database detail");
  });

  it("sends security and no-store headers", async () => {
    const res = await request(app).get("/api/v1/labels");
    expect(res.headers).toMatchObject({
      "x-request-id": expect.stringMatching(/^[a-f0-9-]+$/),
      "cache-control": "private, no-store",
      "x-frame-options": expect.any(String),
      "x-content-type-options": "nosniff",
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-embedder-policy": "require-corp",
      "strict-transport-security": expect.stringContaining("max-age="),
    });
    expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(res.headers["content-security-policy"]).toContain("report-uri /api/v1/csp-violation");
    for (const feature of ["camera", "microphone", "geolocation", "payment"]) {
      expect(res.headers["permissions-policy"]).toContain(`${feature}=()`);
    }
  });

  it("rejects an unsafe session request without a CSRF token", async () => {
    const res = await request(app).post("/api/v1/tasks").send({ title: "test" });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CSRF_INVALID");
  });

  it("rejects oversized request bodies", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(app).post("/api/v1/auth/login").send({ data: "x".repeat(200 * 1024) });
    log.mockRestore();
    expect(res.status).toBe(413);
  });

  it.each(["post", "patch"] as const)("rejects non-JSON %s bodies with 415", async (method) => {
    const res = await request(app)[method]("/api/v1/tasks").set("Content-Type", "text/plain").send("title=plain");
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("does not apply the 415 gate on /auth paths", async () => {
    // /auth handlers validate their fields themselves.
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("Content-Type", "text/plain")
      .send("email=x@example.com");
    expect(res.status).not.toBe(415);
  });

  it("answers OPTIONS preflight requests with 204", async () => {
    const res = await request(app).options("/api/v1/tasks");
    expect(res.status).toBe(204);
  });

  it("allows non-JSON content-type on GET requests", async () => {
    const res = await request(app)
      .get("/api/v1/labels")
      .set("Content-Type", "text/plain");
    expect(res.status).not.toBe(415);
  });

  it("uses the client IP after two trusted proxies and ignores earlier spoofed values", async () => {
    const first = await request(app)
      .get("/api/v1/labels")
      .set("X-Forwarded-For", "192.0.2.99, 198.51.100.10, 10.0.0.5");
    const second = await request(app)
      .get("/api/v1/labels")
      .set("X-Forwarded-For", "192.0.2.99, 198.51.100.11, 10.0.0.5");
    const spoofed = await request(app)
      .get("/api/v1/labels")
      .set("X-Forwarded-For", "192.0.2.100, 198.51.100.10, 10.0.0.5");

    expect(app.get("trust proxy")).toBe(2);
    expect(first.headers["x-test-client-ip"]).toBe("198.51.100.10");
    expect(second.headers["x-test-client-ip"]).toBe("198.51.100.11");
    expect(spoofed.headers["x-test-client-ip"]).toBe("198.51.100.10");
  });
});

describe("startup", () => {
  it("does not listen when production sync initialization fails", async () => {
    vi.mocked(redisClient.connect).mockRejectedValueOnce(new Error("Redis unavailable"));
    const listen = vi.spyOn(httpServer, "listen");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(start()).rejects.toThrow("Redis unavailable");
    expect(listen).not.toHaveBeenCalled();

    log.mockRestore();
    listen.mockRestore();
  });
});

describe("graceful shutdown", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("closes idle connections and exits after the HTTP server drains", () => {
    vi.useFakeTimers();
    let finishClose: (() => void) | undefined;
    const close = vi.spyOn(httpServer, "close").mockImplementation((callback) => {
      finishClose = () => callback?.();
      return httpServer;
    });
    const closeIdleConnections = vi.spyOn(httpServer, "closeIdleConnections").mockImplementation(() => {});
    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    const shutdown = createShutdownHandler(httpServer);

    shutdown("SIGTERM");
    shutdown("SIGINT");

    expect(close).toHaveBeenCalledTimes(1);
    expect(closeIdleConnections).toHaveBeenCalledTimes(1);
    expect(exit).not.toHaveBeenCalled();

    finishClose?.();

    expect(exit).toHaveBeenCalledWith(0);
    vi.advanceTimersByTime(10_000);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it("forces exit after ten seconds if the server does not drain", () => {
    vi.useFakeTimers();
    vi.spyOn(httpServer, "close").mockImplementation(() => httpServer);
    vi.spyOn(httpServer, "closeIdleConnections").mockImplementation(() => {});
    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);

    createShutdownHandler(httpServer)("SIGTERM");
    vi.advanceTimersByTime(10_000);

    expect(exit).toHaveBeenCalledWith(1);
  });
});
