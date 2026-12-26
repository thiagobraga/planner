import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Request } from "express";

import { securityLog } from "../securityLogger.js";

function mockReq(overrides?: Partial<Request>): Request {
  return {
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    res: { getHeader: () => "req-123" },
    ...overrides,
  } as unknown as Request;
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("securityLog", () => {
  const cases: Array<{ name: string; fn: () => void; expectedType: string }> = [
    {
      name: "authLoginSuccess",
      fn: () => securityLog.authLoginSuccess(mockReq(), "u1"),
      expectedType: "auth:login:success",
    },
    {
      name: "authLoginFailure",
      fn: () => securityLog.authLoginFailure(mockReq(), "invalid-credentials"),
      expectedType: "auth:login:failure",
    },
    {
      name: "authLogout",
      fn: () => securityLog.authLogout(mockReq(), "u1", 42),
      expectedType: "auth:logout",
    },
    {
      name: "authRegisterSuccess",
      fn: () => securityLog.authRegisterSuccess(mockReq(), "u1"),
      expectedType: "auth:register:success",
    },
    {
      name: "authRegisterFailure",
      fn: () => securityLog.authRegisterFailure(mockReq(), "email-exists"),
      expectedType: "auth:register:failure",
    },
    {
      name: "rateLimitActivated",
      fn: () => securityLog.rateLimitActivated(mockReq(), "login:u1", 900000),
      expectedType: "rate-limit:activated",
    },
    {
      name: "rateLimitExceeded",
      fn: () => securityLog.rateLimitExceeded(mockReq(), "login:u1", 10),
      expectedType: "rate-limit:exceeded",
    },
    {
      name: "sessionRevoked",
      fn: () => securityLog.sessionRevoked("u1", "manual"),
      expectedType: "auth:session:revoked",
    },
    {
      name: "sessionExpired",
      fn: () => securityLog.sessionExpired("u1", 1),
      expectedType: "auth:session:expired",
    },
    {
      name: "passwordChanged",
      fn: () => securityLog.passwordChanged("u1"),
      expectedType: "auth:password:change",
    },
    {
      name: "provisioningUserCreated",
      fn: () => securityLog.provisioningUserCreated("u1", "test@example.com"),
      expectedType: "provisioning:user:created",
    },
    {
      name: "migrationStarted",
      fn: () => securityLog.migrationStarted(),
      expectedType: "migration:started",
    },
    {
      name: "migrationCompleted",
      fn: () => securityLog.migrationCompleted(3),
      expectedType: "migration:completed",
    },
    {
      name: "migrationFailed",
      fn: () => securityLog.migrationFailed("connection lost"),
      expectedType: "migration:failed",
    },
    { name: "backupCreated", fn: () => securityLog.backupCreated("/backups/db.sql", 1024), expectedType: "backup:created" },
    { name: "backupRestored", fn: () => securityLog.backupRestored("/backups/db.sql"), expectedType: "backup:restored" },
    {
      name: "backupRestoreVerified",
      fn: () => securityLog.backupRestoreVerified({ users: 1, tasks: 10 }),
      expectedType: "backup:restore:verified",
    },
    { name: "backupFailed", fn: () => securityLog.backupFailed("disk full"), expectedType: "backup:failed" },
  ];

  it.each(cases)("logs $name with an id, a timestamp and its type", ({ fn, expectedType }) => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    fn();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(spy.mock.calls[0][0])).toMatchObject({
      id: expect.any(String),
      timestamp: expect.any(String),
      type: expectedType,
    });
  });

  it("includes request context when req is provided", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    securityLog.authLoginSuccess(mockReq(), "u1");
    const event = JSON.parse(spy.mock.calls[0][0]);
    expect(event.requestId).toBe("req-123");
    expect(event.ip).toBe("127.0.0.1");
    expect(event.userId).toBe("u1");
  });

  it("omits request context when req is absent", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    securityLog.passwordChanged("u1");
    const event = JSON.parse(spy.mock.calls[0][0]);
    expect(event.requestId).toBeUndefined();
    expect(event.ip).toBeUndefined();
  });

  it("authLoginFailure includes reason in metadata", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    securityLog.authLoginFailure(mockReq(), "rate-limited");
    const event = JSON.parse(spy.mock.calls[0][0]);
    expect(event.metadata.reason).toBe("rate-limited");
  });
});
