import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppError } from "../../utils/AppError.js";

const mockQuery = vi.fn();

vi.mock("../../db/pool.js", () => ({
  default: {
    query: (...args: unknown[]) => mockQuery(...args),
  },
}));

import { searchEntities, validateQuery } from "../searchService.js";

beforeEach(() => {
  mockQuery.mockReset();
});

describe("searchService", () => {

  describe("validateQuery", () => {
    it("rejects queries > 200 chars", () => {
      expect(() => validateQuery("x".repeat(201))).toThrow(AppError);
    });

    it("flags queries < 2 chars as tooShort", () => {
      expect(validateQuery("a")).toEqual({ tooShort: true });
      expect(validateQuery("")).toEqual({ tooShort: true });
    });

    it("accepts 2-200 char queries", () => {
      expect(validateQuery("hi")).toEqual({ tooShort: false });
      expect(validateQuery("x".repeat(200))).toEqual({ tooShort: false });
    });
  });

  describe("searchEntities", () => {
    it("returns empty for query < 2 chars without querying db", async () => {
      const result = await searchEntities("u1", "a");
      expect(result).toEqual({ tasks: [], collections: [], labels: [] });
      expect(mockQuery).not.toHaveBeenCalled();
    });

    it("queries all three entity types with ILIKE pattern", async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [{ id: "t1", text: "Task one", description: null, updated_at: "2024-01-01T00:00:00Z" }] })
        .mockResolvedValueOnce({ rows: [{ id: "p1", text: "Collection alpha", updated_at: "2024-01-02T00:00:00Z" }] })
        .mockResolvedValueOnce({ rows: [{ id: "l1", text: "alpha-label", updated_at: "2024-01-03T00:00:00Z" }] });

      const result = await searchEntities("u1", "alpha");

      expect(result.tasks).toHaveLength(1);
      expect(result.collections).toHaveLength(1);
      expect(result.labels).toHaveLength(1);
      expect(result.tasks[0]).toMatchObject({ id: "t1", type: "task", text: "Task one" });
      expect(result.collections[0]).toMatchObject({ id: "p1", type: "collection" });
      expect(result.labels[0]).toMatchObject({ id: "l1", type: "label" });

      // ILIKE pattern is wrapped
      expect(mockQuery.mock.calls[0][1]).toEqual(["u1", "%alpha%", 50]);
    });

    it("escapes LIKE meta-characters in query", async () => {
      mockQuery.mockResolvedValue({ rows: [] });
      await searchEntities("u1", "50%_off");
      // %, _, \ should each be escaped with backslash
      expect(mockQuery.mock.calls[0][1][1]).toBe("%50\\%\\_off%");
    });

    it("rejects queries > 200 chars", async () => {
      await expect(searchEntities("u1", "x".repeat(201))).rejects.toBeInstanceOf(AppError);
    });
  });
});
