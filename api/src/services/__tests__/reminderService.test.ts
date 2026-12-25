import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppError } from "../../utils/AppError.js";

const mockQuery = vi.fn();

vi.mock("../../db/pool.js", () => ({
  default: {
    query: (...args: unknown[]) => mockQuery(...args),
  },
}));

vi.mock("uuid", () => ({
  v4: () => "rem-uuid",
}));

import {
  createReminder,
  listRemindersForTask,
  deleteReminder,
  validateRemindAt,
} from "../reminderService.js";

beforeEach(() => {
  mockQuery.mockReset();
});

const now = new Date("2024-06-15T12:00:00Z");

describe("validateRemindAt", () => {
  it("accepts a future ISO datetime", () => {
    expect(() => validateRemindAt("2024-06-15T13:00:00Z", now)).not.toThrow();
  });

  it("rejects non-string inputs", () => {
    expect(() => validateRemindAt(12345 as unknown, now)).toThrow(AppError);
  });

  it("rejects invalid datetimes", () => {
    expect(() => validateRemindAt("not-a-date", now)).toThrow(AppError);
  });

  it("rejects past datetimes", () => {
    expect(() => validateRemindAt("2024-06-15T11:00:00Z", now)).toThrow(AppError);
  });

  it("rejects exactly-now datetimes", () => {
    expect(() => validateRemindAt("2024-06-15T12:00:00Z", now)).toThrow(AppError);
  });
});

describe("createReminder", () => {
  it("verifies task access, validates datetime, and inserts", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ collection_id: "p1" }] }) // task access
      .mockResolvedValueOnce({
        rows: [{
          id: "rem-uuid",
          task_id: "t1",
          user_id: "u1",
          remind_at: "2024-06-15T13:00:00.000Z",
          is_fired: false,
          created_at: "2024-06-15T12:00:00Z",
        }],
      });

    const result = await createReminder("t1", "u1", "2024-06-15T13:00:00Z", now);
    expect(result.id).toBe("rem-uuid");
    expect(result.taskId).toBe("t1");

    expect(mockQuery.mock.calls[1][0]).toMatch(/INSERT INTO reminders/);
  });

  it("rejects when task is not accessible", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    await expect(createReminder("t1", "u1", "2024-06-15T13:00:00Z", now))
      .rejects.toBeInstanceOf(AppError);
  });

  it("rejects past datetime before querying db", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ collection_id: "p1" }] });
    await expect(createReminder("t1", "u1", "2024-06-15T11:00:00Z", now))
      .rejects.toBeInstanceOf(AppError);
  });
});

describe("listRemindersForTask", () => {
  it("verifies access then returns reminders ordered by remind_at", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ collection_id: "p1" }] })
      .mockResolvedValueOnce({ rows: [] });

    await listRemindersForTask("t1", "u1");
    expect(mockQuery.mock.calls[1][0]).toMatch(/ORDER BY remind_at ASC/);
  });
});

describe("deleteReminder", () => {
  it("scopes by user id", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: "rem-1" }] });
    await deleteReminder("rem-1", "u1");
    expect(mockQuery.mock.calls[0][1]).toEqual(["rem-1", "u1"]);
  });

  it("404s when not found / not owned", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    await expect(deleteReminder("rem-x", "u1")).rejects.toBeInstanceOf(AppError);
  });
});
