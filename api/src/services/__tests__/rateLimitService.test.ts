import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const redis = vi.hoisted(() => {
  const entries = new Map<string, { count: number; expiresAt: number }>();
  const state = { isReady: true, failing: false, isProduction: false, disableInDev: false };
  const live = (key: string) => {
    const entry = entries.get(key);
    return entry && entry.expiresAt > Date.now() ? entry : undefined;
  };
  const guard = () => {
    if (state.failing) throw new Error("Redis connection lost");
  };
  const client = {
    get isReady() {
      return state.isReady;
    },
    get: async (key: string) => (guard(), live(key)?.count.toString() ?? null),
    incr: async (key: string) => {
      guard();
      const entry = live(key) ?? { count: 0, expiresAt: Infinity };
      entry.count++;
      entries.set(key, entry);
      return entry.count;
    },
    expire: async (key: string, seconds: number) => {
      guard();
      const entry = live(key);
      if (entry) entry.expiresAt = Date.now() + seconds * 1000;
      return true;
    },
    del: async (key: string) => (guard(), entries.delete(key) ? 1 : 0),
  };
  return { entries, state, client };
});

vi.mock("../../db/redis.js", () => ({ redisClient: redis.client }));

vi.mock("../../config.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../config.js")>()),
  get IS_PRODUCTION() {
    return redis.state.isProduction;
  },
  get DISABLE_RATE_LIMITS_IN_DEV() {
    return redis.state.disableInDev;
  },
}));

type Service = typeof import("../rateLimitService.js");
let service: Service;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  redis.entries.clear();
  Object.assign(redis.state, { isReady: true, failing: false, isProduction: false, disableInDev: false });
  service = await import("../rateLimitService.js");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const times = async (count: number, action: () => Promise<unknown>) => {
  for (let i = 0; i < count; i++) await action();
};
const attempt = (email = "user@example.com", ip = "1.2.3.4") => service.incrementLoginAttempts(email, ip);
const check = (email = "user@example.com", ip = "1.2.3.4") => service.checkLoginRate(email, ip);

const redisModes = [
  ["Redis up", () => {}],
  ["Redis not ready", () => { redis.state.isReady = false; }],
  ["Redis erroring", () => { redis.state.failing = true; }],
] as const;

describe.each(redisModes)("with %s", (_mode, arrange) => {
  beforeEach(arrange);

  it("locks an account after 10 failures from any address, for 15 minutes", async () => {
    for (let i = 0; i < 10; i++) await attempt("user@example.com", `10.0.0.${i}`);

    await expect(check()).resolves.toMatchObject({ allowed: false, remaining: 0 });
    await expect(check("other@example.com")).resolves.toMatchObject({ allowed: true, remaining: 10 });
    vi.advanceTimersByTime(901_000);
    await expect(check()).resolves.toMatchObject({ allowed: true, remaining: 10 });
  });

  it("locks an address after 20 failures across accounts", async () => {
    for (let i = 0; i < 20; i++) await attempt(`user${i}@example.com`);

    await expect(check("fresh@example.com")).resolves.toMatchObject({ allowed: false });
  });

  it("does not extend the window on later attempts", async () => {
    await attempt();
    vi.advanceTimersByTime(600_000);
    await attempt();
    vi.advanceTimersByTime(301_000);

    await expect(check()).resolves.toMatchObject({ remaining: 10 });
  });

  it("clears the count after a successful login", async () => {
    await times(10, () => attempt());

    await service.clearLoginRate("user@example.com", "1.2.3.4");

    if (!redis.state.failing) await expect(check()).resolves.toMatchObject({ allowed: true, remaining: 10 });
  });

  it.each([
    ["registration", 3, "checkRegistrationRate", "incrementRegistrationAttempts"],
    ["password reset", 5, "checkPasswordResetRate", "incrementPasswordResetAttempts"],
  ] as const)("limits %s to %i per address", async (_name, max, checkName, incrementName) => {
    await expect(service[checkName]("1.2.3.4")).resolves.toEqual({ allowed: true, remaining: max, retryAfterSeconds: 0 });

    await times(max - 1, () => service[incrementName]("1.2.3.4"));
    await expect(service[checkName]("1.2.3.4")).resolves.toMatchObject({ allowed: true, remaining: 1 });
    await service[incrementName]("1.2.3.4");

    await expect(service[checkName]("1.2.3.4")).resolves.toMatchObject({ allowed: false, remaining: 0 });
    await expect(service[checkName]("5.6.7.8")).resolves.toMatchObject({ allowed: true });
  });
});

describe("rate limit storage", () => {
  it("never puts the raw email in a key", async () => {
    await attempt();

    expect([...redis.entries.keys()].join()).not.toContain("user@example.com");
  });

  it("warns once in production while Redis is not ready", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
    redis.state.isProduction = true;
    redis.state.isReady = false;

    await check();
    await check();

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("never limits when disabled in development", async () => {
    redis.state.disableInDev = true;

    await times(30, () => attempt());
    await times(10, () => service.incrementRegistrationAttempts("1.2.3.4"));
    await times(10, () => service.incrementPasswordResetAttempts("1.2.3.4"));

    await expect(check()).resolves.toMatchObject({ allowed: true, remaining: 10 });
    await expect(service.checkRegistrationRate("1.2.3.4")).resolves.toMatchObject({ allowed: true, remaining: 3 });
    await expect(service.checkPasswordResetRate("1.2.3.4")).resolves.toMatchObject({ allowed: true, remaining: 5 });
  });
});
