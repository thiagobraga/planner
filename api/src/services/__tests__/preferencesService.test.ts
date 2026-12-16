import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppError } from "../../utils/AppError.js";

const mockQuery = vi.fn();
const mockBuildEvent = vi.fn((input: unknown) => ({ id: "sync-1", emittedAt: "2026-07-11T00:00:00.000Z", ...(input as object) }));
const mockPublishEvent = vi.fn();

vi.mock("../../db/pool.js", () => ({
  default: {
    query: (...args: unknown[]) => mockQuery(...args),
  },
}));

vi.mock("../syncService.js", () => ({
  buildEvent: (input: unknown) => mockBuildEvent(input),
  publishEvent: (event: unknown) => mockPublishEvent(event),
}));

import { getPreferences, updatePreferences } from "../preferencesService.js";
import { validatePreferences } from "../preferencesValidation.js";

beforeEach(() => {
  mockQuery.mockReset();
  mockBuildEvent.mockClear();
  mockPublishEvent.mockReset();
  mockPublishEvent.mockResolvedValue(undefined);
});

const prefsRow = {
  user_id: "u1",
  time_zone: "UTC",
  week_start: "sunday",
  theme: "system",
  notifications_enabled: true,
  font: "lora",
  show_dots: true,
  background: "beige",
  small_caps: false,
  hide_completed_tasks: false,
  show_notes: true,
  show_checkboxes: false,
  locale: "en",
  date_format: "MMM DD ddd",
  collapsed_collection_ids: [],
  board_view_modes: {},
  daily_view: { style: "notebook", range: "week" },
  full_width: false,
};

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

describe("getPreferences", () => {
  it("returns the preferences row", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [prefsRow] });
    const p = await getPreferences("u1");
    expect(p.timeZone).toBe("UTC");
    expect(p.weekStart).toBe("sunday");
    expect(p.theme).toBe("system");
    expect(p.notificationsEnabled).toBe(true);
    expect(p.hideCompletedTasks).toBe(false);
    expect(p.showNotes).toBe(true);
    expect(p.showCheckboxes).toBe(false);
    expect(p.locale).toBe("en");
    expect(p.collapsedCollectionIds).toEqual([]);
    expect(p.boardViewModes).toEqual({});
  });

  it("404s when no preferences", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    await expect(getPreferences("u1")).rejects.toBeInstanceOf(AppError);
  });
});

describe("updatePreferences", () => {
  it("validates then updates only provided fields", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...prefsRow, theme: "dark" }] });
    const p = await updatePreferences("u1", { theme: "dark" });
    expect(p.theme).toBe("dark");

    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/theme = \$1/);
    expect(sql).not.toMatch(/time_zone/);
  });

  it("publishes a user-scoped preferences sync event after update", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...prefsRow, background: "white" }] });

    const p = await updatePreferences("u1", { background: "white" });

    expect(p.background).toBe("white");
    expect(mockBuildEvent).toHaveBeenCalledWith({
      entityType: "preferences",
      eventType: "updated",
      entityId: "u1",
      userId: "u1",
      payload: p,
    });
    expect(mockPublishEvent).toHaveBeenCalledWith(expect.objectContaining({
      entityType: "preferences",
      eventType: "updated",
      entityId: "u1",
      userId: "u1",
      payload: p,
    }));
  });

  it.each(["dark", "system"])("accepts the %s background", async (background) => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...prefsRow, background }] });

    const p = await updatePreferences("u1", { background });

    expect(p.background).toBe(background);
    expect(mockQuery.mock.calls[0][0]).toMatch(/background = \$1/);
  });

  it("rejects an unknown background", async () => {
    await expect(updatePreferences("u1", { background: "purple" })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("returns existing prefs when input is empty", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [prefsRow] });
    const p = await updatePreferences("u1", {});
    expect(p.theme).toBe("system");
    expect(mockQuery.mock.calls[0][0]).toMatch(/SELECT/);
    expect(mockPublishEvent).not.toHaveBeenCalled();
  });

  it("updates behavior toggles and publishes the merged payload", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...prefsRow, hide_completed_tasks: true, show_notes: false }] });

    const p = await updatePreferences("u1", { hideCompletedTasks: true, showNotes: false });

    expect(p.hideCompletedTasks).toBe(true);
    expect(p.showNotes).toBe(false);
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/hide_completed_tasks = \$1/);
    expect(sql).toMatch(/show_notes = \$2/);
    expect(mockBuildEvent).toHaveBeenCalledWith(expect.objectContaining({ payload: p }));
  });

  it("updates the agent change notices toggle", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...prefsRow, agent_change_notices: true }] });

    const p = await updatePreferences("u1", { agentChangeNotices: true });

    expect(p.agentChangeNotices).toBe(true);
    expect(mockQuery.mock.calls[0][0]).toMatch(/agent_change_notices = \$1/);
  });

  it("updates locale and persists the locale field", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...prefsRow, locale: "pt-BR" }] });

    const p = await updatePreferences("u1", { locale: "pt-BR" });

    expect(p.locale).toBe("pt-BR");
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/locale = \$1/);
  });

  it("normalizes and persists collapsed collection IDs in the sync payload", async () => {
    const collectionId = "11111111-1111-4111-8111-111111111111";
    mockQuery.mockResolvedValueOnce({
      rows: [{ ...prefsRow, collapsed_collection_ids: [collectionId] }],
    });

    const p = await updatePreferences("u1", {
      collapsedCollectionIds: [collectionId, collectionId],
    });

    expect(p.collapsedCollectionIds).toEqual([collectionId]);
    expect(mockQuery.mock.calls[0][0]).toMatch(/collapsed_collection_ids = \$1/);
    expect(mockQuery.mock.calls[0][1]).toEqual([[collectionId], "u1"]);
    expect(mockBuildEvent).toHaveBeenCalledWith(expect.objectContaining({ payload: p }));
  });

  it("merges board view modes into the stored JSONB field", async () => {
    const boardViewModes = {
      "11111111-1111-4111-8111-111111111111": { layout: "columns" as const, groupBy: "priority" as const },
    };
    mockQuery.mockResolvedValueOnce({ rows: [{ ...prefsRow, board_view_modes: boardViewModes }] });

    const p = await updatePreferences("u1", { boardViewModes });

    expect(p.boardViewModes).toEqual(boardViewModes);
    expect(mockQuery.mock.calls[0][0]).toMatch(/board_view_modes = board_view_modes \|\|/);
    expect(mockQuery.mock.calls[0][1]).toEqual([boardViewModes, "u1"]);
  });

  it("rejects invalid input before db call", async () => {
    await expect(updatePreferences("u1", { theme: "neon" })).rejects.toBeInstanceOf(AppError);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("rejects invalid collapsed collection IDs before db call", async () => {
    await expect(updatePreferences("u1", {
      collapsedCollectionIds: ["not-a-uuid"],
    })).rejects.toBeInstanceOf(AppError);
    expect(mockQuery).not.toHaveBeenCalled();
    expect(mockPublishEvent).not.toHaveBeenCalled();
  });
});
