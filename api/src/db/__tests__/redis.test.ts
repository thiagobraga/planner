import { describe, it, expect, vi } from "vitest";

const mockConnect = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock("redis", () => ({
  createClient: vi.fn().mockReturnValue({
    connect: mockConnect,
    on: vi.fn(),
    subscribe: vi.fn(),
    psubscribe: vi.fn(),
    isReady: false,
  }),
}));

import { connectRedis } from "../redis.js";

describe("redis clients", () => {
  it("connectRedis calls connect on all three clients", async () => {
    mockConnect.mockClear();
    await connectRedis();
    expect(mockConnect).toHaveBeenCalledTimes(3);
  });

  it("connectRedis handles connection errors gracefully", async () => {
    mockConnect.mockClear();
    mockConnect.mockRejectedValueOnce(new Error("Connection refused"));

    await expect(connectRedis()).rejects.toThrow("Connection refused");
  });
});
