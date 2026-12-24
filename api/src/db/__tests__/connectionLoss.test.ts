import { afterEach, describe, expect, it, vi } from "vitest";
import pool from "../pool.js";
import { redisClient, redisPubClient, redisSubClient } from "../redis.js";

// An "error" event without a listener is thrown, which ends the process.
describe("a lost database connection", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["PostgreSQL pool", pool],
    ["Redis client", redisClient],
    ["Redis publisher", redisPubClient],
    ["Redis subscriber", redisSubClient],
  ])("does not end the process: %s", (_name, connection) => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => connection.emit("error", new Error("Socket closed unexpectedly"))).not.toThrow();
    expect(logged).toHaveBeenCalledWith(expect.any(String), "Socket closed unexpectedly");
  });
});
