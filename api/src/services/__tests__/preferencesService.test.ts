import { describe, it, expect } from "vitest";
import { AppError } from "../../utils/AppError.js";
import { validatePreferences } from "../preferencesValidation.js";

describe("validatePreferences", () => {
  it.each(["nord-light", "nord-dark"])("accepts %s background without changing legacy theme values", (background) => {
    expect(() => validatePreferences({ background })).not.toThrow();
    expect(() => validatePreferences({ theme: background })).toThrow(AppError);
  });

  it("rejects invalid timezone", () => {
    expect(() => validatePreferences({ timeZone: "Mars/Olympus" })).toThrow(AppError);
  });

  it("accepts valid IANA timezone", () => {
    expect(() => validatePreferences({ timeZone: "America/New_York" })).not.toThrow();
  });

  it("rejects invalid weekStart", () => {
    expect(() => validatePreferences({ weekStart: "wednesday" })).toThrow(AppError);
  });

  it("accepts sunday/monday for weekStart", () => {
    expect(() => validatePreferences({ weekStart: "sunday" })).not.toThrow();
    expect(() => validatePreferences({ weekStart: "monday" })).not.toThrow();
  });

  it("rejects invalid theme", () => {
    expect(() => validatePreferences({ theme: "rainbow" })).toThrow(AppError);
  });

  it("accepts light/dark/system theme", () => {
    expect(() => validatePreferences({ theme: "light" })).not.toThrow();
    expect(() => validatePreferences({ theme: "dark" })).not.toThrow();
    expect(() => validatePreferences({ theme: "system" })).not.toThrow();
  });

  it("rejects non-boolean notificationsEnabled", () => {
    expect(() => validatePreferences({ notificationsEnabled: "yes" as unknown as boolean })).toThrow(AppError);
  });

  it("rejects non-boolean behavior toggles", () => {
    expect(() => validatePreferences({ hideCompletedTasks: "yes" as unknown as boolean })).toThrow(AppError);
    expect(() => validatePreferences({ showNotes: "yes" as unknown as boolean })).toThrow(AppError);
    expect(() => validatePreferences({ showCheckboxes: 1 as unknown as boolean })).toThrow(AppError);
    expect(() => validatePreferences({ agentChangeNotices: "yes" as unknown as boolean })).toThrow(AppError);
    expect(() => validatePreferences({ moveCompletedToEnd: "yes" as unknown as boolean })).toThrow(AppError);
    expect(() => validatePreferences({ moveCompletedToEnd: false })).not.toThrow();
  });

  it("rejects unsupported locale", () => {
    expect(() => validatePreferences({ locale: "es" })).toThrow(AppError);
  });

  it("accepts supported locales", () => {
    expect(() => validatePreferences({ locale: "en" })).not.toThrow();
    expect(() => validatePreferences({ locale: "pt-BR" })).not.toThrow();
  });

  it("accepts an array of collection UUIDs", () => {
    expect(() => validatePreferences({
      collapsedCollectionIds: ["11111111-1111-4111-8111-111111111111"],
    })).not.toThrow();
  });

  it("rejects malformed collapsed collection IDs", () => {
    expect(() => validatePreferences({ collapsedCollectionIds: "bad" as unknown as string[] })).toThrow(AppError);
    expect(() => validatePreferences({ collapsedCollectionIds: ["not-a-uuid"] })).toThrow(AppError);
    expect(() => validatePreferences({ collapsedCollectionIds: [123 as unknown as string] })).toThrow(AppError);
  });

  it("accepts valid per-collection board modes", () => {
    expect(() => validatePreferences({
      boardViewModes: {
        "11111111-1111-4111-8111-111111111111": { layout: "columns", style: "cards", groupBy: "status" },
      },
    })).not.toThrow();
  });

  it("validates the Daily view and full width", () => {
    expect(() => validatePreferences({ dailyView: { style: "cards", range: "upcoming" }, fullWidth: true })).not.toThrow();
    expect(() => validatePreferences({ dailyView: { style: "cards", range: "d7" as "d6" } })).toThrow(AppError);
    expect(() => validatePreferences({ dailyView: { style: "list" as "cards", range: "week" } })).toThrow(AppError);
    expect(() => validatePreferences({ fullWidth: 1 as unknown as boolean })).toThrow(AppError);
  });

  it("rejects board modes with unknown fields", () => {
    expect(() => validatePreferences({
      boardViewModes: { "11111111-1111-4111-8111-111111111111": { view: "kanban" } as never },
    })).toThrow(AppError);
  });

  it("rejects malformed board mode keys, values, and oversized maps", () => {
    expect(() => validatePreferences({
      boardViewModes: { "not-a-uuid": { layout: "columns" } },
    })).toThrow(AppError);
    expect(() => validatePreferences({
      boardViewModes: {
        "11111111-1111-4111-8111-111111111111": { layout: "grid" as "columns" },
      },
    })).toThrow(AppError);

    const oversized = Object.fromEntries(
      Array.from({ length: 201 }, (_, index) => [
        `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
        { groupBy: "priority" as const },
      ]),
    );
    expect(() => validatePreferences({ boardViewModes: oversized })).toThrow(AppError);
  });

  it("aggregates multiple errors", () => {
    try {
      validatePreferences({ timeZone: "x", theme: "y", weekStart: "z" });
      expect.fail("should throw");
    } catch (e) {
      const err = e as AppError;
      expect(err.details).toHaveLength(3);
    }
  });
});
