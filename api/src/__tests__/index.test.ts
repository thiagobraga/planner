import { afterEach, describe, it, expect, vi } from "vitest";
import request from "supertest";
import type { Request, Response, NextFunction } from "express";

// vi.mock factories are hoisted above the module body, so a shared helper has to
// be declared with vi.hoisted() to exist by the time a factory runs.
const { passthrough } = vi.hoisted(() => ({
  passthrough: () =>
    vi.fn((_req: Request, _res: Response, next: NextFunction) => next()),
}));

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

vi.mock("../middleware/csrf.js", () => ({
  csrfProtection: passthrough(),
}));

vi.mock("../middleware/origin.js", () => ({
  originCheck: passthrough(),
}));

vi.mock("../middleware/errorHandler.js", () => ({
  errorHandler: vi.fn(
    (_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      res.status(500).json({ error: { code: "INTERNAL_ERROR" } });
    },
  ),
}));

vi.mock("../middleware/notFound.js", () => ({
  notFound: vi.fn((_req: Request, res: Response) => {
    res.status(404).json({ error: { code: "NOT_FOUND" } });
  }),
}));

vi.mock("../routes/auth.js", () => ({ default: passthrough() }));

vi.mock("../routes/tasks.js", () => ({
  default: vi.fn((_req: Request, _res: Response, next: NextFunction) =>
    next(new Error("Test error")),
  ),
}));
vi.mock("../routes/labels.js", () => ({ default: passthrough() }));
vi.mock("../routes/collections.js", () => ({ default: passthrough() }));
vi.mock("../routes/sections.js", () => ({ default: passthrough() }));
vi.mock("../routes/views.js", () => ({ default: passthrough() }));
vi.mock("../routes/filters.js", () => ({ default: passthrough() }));
vi.mock("../routes/search.js", () => ({ default: passthrough() }));
vi.mock("../routes/reminders.js", () => ({
  default: passthrough(),
  taskReminderRouter: passthrough(),
}));
vi.mock("../routes/comments.js", () => ({
  default: passthrough(),
  taskCommentRouter: passthrough(),
}));
vi.mock("../routes/preferences.js", () => ({ default: passthrough() }));
vi.mock("../routes/habits.js", () => ({ default: passthrough() }));
vi.mock("../routes/habitGroups.js", () => ({ default: passthrough() }));
vi.mock("../routes/activity.js", () => ({ default: passthrough() }));
vi.mock("../routes/collaboration.js", () => ({
  default: passthrough(),
  collectionCollabRouter: passthrough(),
}));

import { redisClient } from "../db/redis.js";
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

  it("GET /api/v1/nonexistent returns 404", async () => {
    const res = await request(app).get("/api/v1/nonexistent");
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty("error");
    expect(res.body.error).toHaveProperty("code", "NOT_FOUND");
  });

  it("error handler catches errors", async () => {
    const res = await request(app).get("/api/v1/tasks");
    expect(res.status).toBe(500);
    expect(res.body).toHaveProperty("error");
    expect(res.body.error).toHaveProperty("code", "INTERNAL_ERROR");
  });

  it("rejects non-JSON content-type on unsafe methods with 415", async () => {
    const res = await request(app)
      .post("/api/v1/tasks")
      .set("Content-Type", "text/plain")
      .send("title=plain");
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("does not apply the 415 gate on /auth paths", async () => {
    // /auth is deliberately exempt: the handlers validate their fields
    // themselves, and since no urlencoded parser is mounted, a form-encoded
    // body never parses - real routes answer 400 VALIDATION_ERROR, never 415.
    // With the auth router stubbed as a passthrough, the request falls through
    // to notFound, so only the gate's non-application is asserted here.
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

  it("closes idle connections and exits after the HTTP server drains", async () => {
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
    await vi.advanceTimersByTimeAsync(0);

    expect(exit).toHaveBeenCalledWith(0);
    vi.advanceTimersByTime(10_000);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it("lets the calendar worker finish the item it is sending before it exits", async () => {
    vi.useFakeTimers();
    vi.spyOn(httpServer, "close").mockImplementation((callback) => {
      callback?.();
      return httpServer;
    });
    vi.spyOn(httpServer, "closeIdleConnections").mockImplementation(() => {});
    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    let finishItem = () => {};
    const stopWorker = () => new Promise<void>((resolve) => { finishItem = resolve; });

    createShutdownHandler(httpServer, stopWorker)("SIGTERM");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(exit).not.toHaveBeenCalled();

    finishItem();
    await vi.advanceTimersByTimeAsync(0);
    expect(exit).toHaveBeenCalledWith(0);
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
