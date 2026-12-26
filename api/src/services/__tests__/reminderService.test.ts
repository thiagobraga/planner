import { describe, it, expect } from "vitest";
import { AppError } from "../../utils/AppError.js";
import { validateRemindAt } from "../reminderService.js";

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
