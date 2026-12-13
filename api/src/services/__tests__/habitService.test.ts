import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppError } from "../../utils/AppError.js";

const mockQuery = vi.fn();

vi.mock("../../db/pool.js", async () =>
  (await import("./mockPool.js")).mockPool((...args: unknown[]) => mockQuery(...args)),
);

vi.mock("../syncService.js", () => ({
  buildEvent: (e: unknown) => e,
  publishEvent: () => Promise.resolve(),
}));

import {
  createHabit,
  updateHabit,
  updateGroup,
  toggleCompletion,
  deleteGroup,
  listHabits,
  deleteHabit,
  listGroups,
  createGroup,
} from "../habitService.js";

beforeEach(() => {
  mockQuery.mockReset();
  // Queries a test does not enumerate - the completion lookup that follows a
  // write, mostly - answer empty rather than undefined.
  mockQuery.mockResolvedValue({ rows: [] });
});

function habitRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "h1",
    user_id: "u1",
    name: "Beber 4L d'água",
    parent_id: null,
    group_id: null,
    order_value: 0,
    ...overrides,
  };
}

function groupRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "g1",
    user_id: "u1",
    name: "Morning routine",
    icon: null,
    order_value: 0,
    ...overrides,
  };
}

describe("createHabit", () => {
  it("rejects a parent that is itself a sub-habit", async () => {
    // getOwnedHabit(parent) -> the proposed parent is already a child
    mockQuery.mockResolvedValueOnce({ rows: [habitRow({ id: "h2", parent_id: "h1" })] });

    await expect(createHabit("u1", { name: "1L", parentId: "h2" })).rejects.toThrow(AppError);
    // Rejected before reaching the INSERT.
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it("rejects a parent owned by another user", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }); // getOwnedHabit finds nothing

    await expect(createHabit("u1", { name: "1L", parentId: "h9" })).rejects.toThrow(AppError);
  });

  it("clears groupId on a sub-habit so it inherits its parent's group", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [habitRow()] }) // validateParent
      .mockResolvedValueOnce({ rows: [habitRow({ id: "h3", parent_id: "h1" })] }) // insert
      .mockResolvedValueOnce({ rows: [] }); // seed completions from parent

    const habit = await createHabit("u1", { name: "1L", parentId: "h1", groupId: "g1" });

    // The group lookup never runs, and NULL is what reaches the INSERT.
    const insertParams = mockQuery.mock.calls[1]?.[1] as unknown[];
    expect(insertParams[3]).toBeNull();
    expect(habit.parentId).toBe("h1");
    expect(habit.groupId).toBeNull();
  });

  it("inherits the parent's own completions so those days stay full", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [habitRow()] }) // validateParent
      .mockResolvedValueOnce({ rows: [habitRow({ id: "h3", parent_id: "h1" })] }) // insert
      .mockResolvedValueOnce({ rows: [{ iso: "2026-07-13" }, { iso: "2026-07-14" }] }); // seed

    const habit = await createHabit("u1", { name: "1L", parentId: "h1" });

    expect(habit.completions).toEqual(["2026-07-13", "2026-07-14"]);
    expect(mockQuery.mock.calls[2]?.[0]).toMatch(/INSERT INTO habit_completions/);
    expect(mockQuery.mock.calls[2]?.[1]).toEqual(["h3", "h1"]);
  });

  it("does not seed completions for a root habit", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [habitRow()] }); // insert only

    const habit = await createHabit("u1", { name: "Journal" });

    expect(habit.completions).toEqual([]);
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it("validates group ownership for a root habit", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }); // getOwnedGroup finds nothing

    await expect(createHabit("u1", { name: "Remédios", groupId: "g9" })).rejects.toThrow(AppError);
  });
});

describe("toggleCompletion", () => {
  it("completes all sub-habits in one database write", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [habitRow()] }) // getOwnedHabit
      .mockResolvedValueOnce({ rows: [{ id: "h2" }, { id: "h3" }] }) // children
      .mockResolvedValueOnce({ rows: [] }); // insert

    const result = await toggleCompletion("u1", "h1", "2026-07-18", true);

    expect(result).toEqual([
      { habitId: "h2", date: "2026-07-18", isCompleted: true },
      { habitId: "h3", date: "2026-07-18", isCompleted: true },
    ]);
    expect(mockQuery).toHaveBeenCalledTimes(3);
    expect(mockQuery.mock.calls[2]?.[0]).toMatch(/INSERT INTO habit_completions/);
    expect(mockQuery.mock.calls[2]?.[1]).toEqual([["h2", "h3"], "2026-07-18"]);
  });

  it("stores a completion for a leaf habit", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [habitRow({ id: "h3", parent_id: "h1" })] }) // getOwnedHabit
      .mockResolvedValueOnce({ rows: [] }) // children -> none
      .mockResolvedValueOnce({ rows: [] }); // insert

    const result = await toggleCompletion("u1", "h3", "2026-07-18", true);

    expect(result).toEqual({ habitId: "h3", date: "2026-07-18", isCompleted: true });
    expect(mockQuery.mock.calls[2]?.[0]).toMatch(/INSERT INTO habit_completions/);
  });

  it("rejects a malformed date before touching the database", async () => {
    await expect(toggleCompletion("u1", "h1", "18/07/2026", true)).rejects.toThrow(AppError);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

describe("updateHabit", () => {
  it("refuses to nest a habit that already has sub-habits", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ "?column?": 1 }] }); // hasChildren -> yes

    await expect(updateHabit("u1", "h1", { parentId: "h2" })).rejects.toThrow(
      /cannot become a sub-habit/,
    );
  });

  it("refuses to make a habit its own parent", async () => {
    await expect(updateHabit("u1", "h1", { parentId: "h1" })).rejects.toThrow(AppError);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("refuses to group a sub-habit directly", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [habitRow({ id: "h3", parent_id: "h1" })] }); // getOwnedHabit

    await expect(updateHabit("u1", "h3", { groupId: "g1" })).rejects.toThrow(
      /belongs to its parent's group/,
    );
  });

  it("renames without touching hierarchy columns", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [habitRow({ name: "Beber 3L d'água" })] });

    const habit = await updateHabit("u1", "h1", { name: "Beber 3L d'água" });

    expect(habit.name).toBe("Beber 3L d'água");
    const sql = mockQuery.mock.calls[0]?.[0] as string;
    expect(sql).not.toMatch(/parent_id/);
    expect(sql).not.toMatch(/group_id/);
  });
});

describe("listHabits", () => {
  it("returns [] when the user has no habits", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await expect(listHabits("u1")).resolves.toEqual([]);
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it("attaches completions to each habit", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [habitRow(), habitRow({ id: "h2", name: "Ler" })] })
      .mockResolvedValueOnce({
        rows: [
          { habit_id: "h1", iso: "2026-08-01" },
          { habit_id: "h1", iso: "2026-08-02" },
        ],
      });

    const habits = await listHabits("u1");

    expect(habits).toHaveLength(2);
    expect(habits[0]).toMatchObject({ id: "h1", completions: ["2026-08-01", "2026-08-02"] });
    expect(habits[1]).toMatchObject({ id: "h2", completions: [] });
  });
});

describe("deleteHabit", () => {
  it("deletes the habit and emits a deleted event", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: "h1" }] });

    await expect(deleteHabit("u1", "h1")).resolves.toBeUndefined();
    expect(mockQuery.mock.calls[0]?.[0]).toMatch(/DELETE FROM habits/);
  });

  it("throws NOT_FOUND when the habit does not belong to the user", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await expect(deleteHabit("u1", "h9")).rejects.toThrow(AppError);
  });
});

describe("listGroups", () => {
  it("returns the user's habit groups", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [groupRow(), groupRow({ id: "g2", name: "Evening" })] });

    const groups = await listGroups("u1");

    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ id: "g1", name: "Morning routine", icon: null, orderValue: 0 });
    expect(groups[1]).toMatchObject({ id: "g2", name: "Evening" });
  });
});

describe("createGroup", () => {
  it("creates a group and emits a created event", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [groupRow()] });

    const group = await createGroup("u1", "Morning routine");

    expect(group).toMatchObject({ id: "g1", name: "Morning routine" });
    expect(mockQuery.mock.calls[0]?.[0]).toMatch(/INSERT INTO habit_groups/);
  });

  it("rejects a blank name", async () => {
    await expect(createGroup("u1", "  ")).rejects.toThrow(AppError);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

describe("deleteGroup", () => {
  it("throws NOT_FOUND when the group does not belong to the user", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await expect(deleteGroup("u1", "g9")).rejects.toThrow(AppError);
  });

  it("deletes the group and leaves its habits to be ungrouped by the FK", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: "g1" }] });

    await expect(deleteGroup("u1", "g1")).resolves.toBeUndefined();
    // Only the group row is touched; no UPDATE on habits.
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0]?.[0]).toMatch(/DELETE FROM habit_groups/);
  });
});

describe("updateGroup", () => {
  it("persists and returns a group icon", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [groupRow({ icon: "🌿" })] });

    const group = await updateGroup("u1", "g1", { icon: "🌿" });

    expect(group.icon).toBe("🌿");
    expect(mockQuery.mock.calls[0]?.[0]).toMatch(/icon = \$1/);
    expect(mockQuery.mock.calls[0]?.[1]).toEqual(["🌿", "g1", "u1"]);
  });

  it("removes a group icon with null", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [groupRow()] });

    const group = await updateGroup("u1", "g1", { icon: null });

    expect(group.icon).toBeNull();
    expect(mockQuery.mock.calls[0]?.[1]).toEqual([null, "g1", "u1"]);
  });

  it("rejects an empty group icon", async () => {
    await expect(updateGroup("u1", "g1", { icon: " " })).rejects.toThrow(AppError);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});
