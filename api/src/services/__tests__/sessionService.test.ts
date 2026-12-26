import { describe, it, expect, afterEach } from "vitest";

import {
  generateRawToken,
  hashToken,
  buildCookieName,
  buildCookieOptions,
  buildClearCookieOptions,
  needsTouch,
} from "../sessionService.js";
import { SESSION_IDLE_TTL_MINUTES } from "../../config.js";

describe("generateRawToken", () => {
  it("generates a base64url string of 43 characters", () => {
    const token = generateRawToken();
    expect(token).toHaveLength(43);
    expect(/^[A-Za-z0-9_-]+$/.test(token)).toBe(true);
  });

  it("generates unique tokens", () => {
    const t1 = generateRawToken();
    const t2 = generateRawToken();
    expect(t1).not.toBe(t2);
  });
});

describe("hashToken", () => {
  it("returns a SHA-256 hex digest", () => {
    const token = "test-raw-token";
    const hash = hashToken(token);
    expect(hash).toHaveLength(64);
    expect(/^[a-f0-9]+$/.test(hash)).toBe(true);
  });

  it("returns deterministic results", () => {
    expect(hashToken("hello")).toBe(hashToken("hello"));
    expect(hashToken("hello")).not.toBe(hashToken("world"));
  });
});

describe("needsTouch", () => {
  const now = new Date("2026-01-01T12:00:00.000Z");
  const session = (lastSeenAt: Date | null) => ({
    userId: "user-1",
    sessionId: 1,
    lastSeenAt,
  });

  it("touches a session that has never been seen", () => {
    expect(needsTouch(session(null), now)).toBe(true);
  });

  it("skips a session seen within the touch interval", () => {
    const seenOneMinuteAgo = new Date(now.getTime() - 60 * 1000);
    expect(needsTouch(session(seenOneMinuteAgo), now)).toBe(false);
  });

  it("touches a session seen longer ago than the touch interval", () => {
    const seenTenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000);
    expect(needsTouch(session(seenTenMinutesAgo), now)).toBe(true);
  });

  // The counter this replaced was shared by every session on the process, so
  // one session's traffic decided whether another's idle window got slid.
  it("decides per session rather than from shared request counts", () => {
    const stale = session(new Date(now.getTime() - 10 * 60 * 1000));
    const fresh = { ...session(new Date(now.getTime() - 1000)), sessionId: 2 };

    for (let i = 0; i < 25; i++) {
      expect(needsTouch(fresh, now)).toBe(false);
    }
    expect(needsTouch(stale, now)).toBe(true);
  });
});

describe("buildCookieName", () => {
  const OLD_ENV = { ...process.env };

  afterEach(() => {
    process.env = { ...OLD_ENV };
  });

  it("returns __Host- prefixed name in production", () => {
    process.env.NODE_ENV = "production";
    expect(buildCookieName()).toBe("__Host-planner_session");
  });

  it("returns unprefixed name in development", () => {
    process.env.NODE_ENV = "development";
    expect(buildCookieName()).toBe("planner_session");
  });
});

describe("buildCookieOptions", () => {
  const OLD_ENV = { ...process.env };

  afterEach(() => {
    process.env = { ...OLD_ENV };
  });

  it("returns secure cookie in production", () => {
    process.env.NODE_ENV = "production";
    const opts = buildCookieOptions();
    expect(opts.secure).toBe(true);
    expect(opts.httpOnly).toBe(true);
  });

  it("returns non-secure cookie in development", () => {
    process.env.NODE_ENV = "development";
    const opts = buildCookieOptions();
    expect(opts.secure).toBe(false);
  });

  // `strict` withholds the cookie on top-level navigation from any other
  // origin, which renders the app logged-out on arrival from a link.
  it("uses SameSite=lax so arriving from an external link keeps the session", () => {
    expect(buildCookieOptions().sameSite).toBe("lax");
  });

  // Without maxAge the cookie is a browser-session cookie and is dropped when
  // the browser closes, no matter how long the server-side session is good for.
  it("carries an explicit lifetime so it survives a browser restart", () => {
    const opts = buildCookieOptions();
    // Tied to the configured idle TTL, not a literal: dev compose sets it to 30 min.
    expect(opts.maxAge).toBe(SESSION_IDLE_TTL_MINUTES * 60 * 1000);
  });
});

describe("buildClearCookieOptions", () => {
  const OLD_ENV = { ...process.env };

  afterEach(() => {
    process.env = { ...OLD_ENV };
  });

  // A __Host- cookie is only removed when the clearing Set-Cookie repeats the
  // attributes it was written with, Secure included.
  it("mirrors the set attributes so the browser accepts the removal", () => {
    process.env.NODE_ENV = "production";
    const set = buildCookieOptions();
    const clear = buildClearCookieOptions();

    expect(clear.secure).toBe(set.secure);
    expect(clear.httpOnly).toBe(set.httpOnly);
    expect(clear.sameSite).toBe(set.sameSite);
    expect(clear.path).toBe(set.path);
  });

  it("omits maxAge, which express replaces with an expiry in the past", () => {
    expect("maxAge" in buildClearCookieOptions()).toBe(false);
  });
});
