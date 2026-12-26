import { describe, expect, it, vi } from "vitest";
import pool from "../../db/pool.js";
import {
  createGroup,
  createHabit,
  deleteGroup,
  deleteHabit,
  listGroups,
  listHabits,
  moveHabit,
  moveHabitGroup,
  toggleCompletion,
  updateGroup,
  updateHabit,
} from "../habitService.js";
import { customFieldHarness } from "./customFieldHarness.js";
import { failNextTransactionOn } from "./failQuery.js";

const h = customFieldHarness();
const userId = () => h.state.owner.userId;
const add = (name: string, extra: { parentId?: string; groupId?: string } = {}) =>
  createHabit(userId(), { name, ...extra });
const list = () => listHabits(userId());
const find = async (id: string) => (await list()).find((habit) => habit.id === id)!;
const names = async () => (await list()).map((habit) => habit.name);
const move = (id: string, position: number, parentId: string | null = null, groupId: string | null = null) =>
  moveHabit(userId(), id, { position, parentId, groupId });
const invalid = { code: "VALIDATION_ERROR", statusCode: 400 };
const DAY = "2026-07-18";

describe("habits and completions", () => {
  it("returns createdAt and each habit's own completions", async () => {
    const water = await add("Water");
    await add("Read");
    await toggleCompletion(userId(), water.id, DAY, true);

    const [first, second] = await list();

    expect(JSON.parse(JSON.stringify(first)).createdAt).toBe(new Date(water.createdAt).toISOString());
    expect(first.completions).toEqual([DAY]);
    expect(second.completions).toEqual([]);
  });

  it("toggles a parent through its sub-habits, and a new sub-habit inherits its days", async () => {
    const parent = await add("Water");
    await toggleCompletion(userId(), parent.id, DAY, true);
    const first = await add("1L", { parentId: parent.id });
    expect(first.completions).toEqual([DAY]);
    const second = await add("2L", { parentId: parent.id });

    await toggleCompletion(userId(), parent.id, "2026-07-19", true);
    expect((await find(first.id)).completions).toContain("2026-07-19");
    expect((await find(second.id)).completions).toContain("2026-07-19");

    await toggleCompletion(userId(), second.id, "2026-07-19", false);
    expect((await find(second.id)).completions).not.toContain("2026-07-19");
    await expect(toggleCompletion(userId(), parent.id, "18/07/2026", true)).rejects.toMatchObject(invalid);
  });

  it("keeps sub-habits one level deep and ungrouped", async () => {
    const group = await createGroup(userId(), "Morning");
    const parent = await add("Parent");
    const child = await add("Child", { parentId: parent.id, groupId: group.id });
    const other = await add("Other");

    expect(child.groupId).toBeNull();
    await expect(add("Grandchild", { parentId: child.id })).rejects.toMatchObject(invalid);
    await expect(updateHabit(userId(), parent.id, { parentId: other.id })).rejects.toThrow(/cannot become a sub-habit/);
    await expect(updateHabit(userId(), other.id, { parentId: other.id })).rejects.toMatchObject(invalid);
    await expect(updateHabit(userId(), child.id, { groupId: group.id })).rejects.toThrow(/parent's group/);
    await expect(updateHabit(userId(), child.id, { name: "Renamed" }))
      .resolves.toMatchObject({ name: "Renamed", parentId: parent.id });
  });

  it("keeps habits and groups out of another user's reach", async () => {
    const habit = await add("Private");
    const group = await createGroup(userId(), "Mine");
    const stranger = h.state.stranger.userId;
    const notFound = { code: "NOT_FOUND" };

    await expect(listHabits(stranger)).resolves.toEqual([]);
    await expect(listGroups(stranger)).resolves.toEqual([]);
    await expect(createHabit(stranger, { name: "No", parentId: habit.id })).rejects.toThrow();
    await expect(createHabit(stranger, { name: "No", groupId: group.id })).rejects.toThrow();
    await expect(toggleCompletion(stranger, habit.id, DAY, true)).rejects.toMatchObject(notFound);
    await expect(updateHabit(stranger, habit.id, { name: "No" })).rejects.toMatchObject(notFound);
    await expect(moveHabit(stranger, habit.id, { position: 0, parentId: null, groupId: null })).rejects.toMatchObject(notFound);
    await expect(deleteHabit(stranger, habit.id)).rejects.toMatchObject(notFound);
    await expect(deleteGroup(stranger, group.id)).rejects.toMatchObject(notFound);
    expect(await names()).toEqual(["Private"]);
  });

  it("deletes a habit and announces it", async () => {
    const habit = await add("Doomed");

    await deleteHabit(userId(), habit.id);

    expect(await list()).toEqual([]);
    await vi.waitFor(() => expect(h.eventsFor(habit.id)).toContainEqual(
      expect.objectContaining({ entityType: "habit", eventType: "deleted" }),
    ));
  });
});

describe("moveHabit", () => {
  it("reorders roots and returns the moved habit with its completions", async () => {
    await add("A");
    await add("B");
    const c = await add("C");
    await toggleCompletion(userId(), c.id, DAY, true);

    const { moved } = await move(c.id, 1);

    expect(moved[0].completions).toEqual([DAY]);
    expect(await names()).toEqual(["A", "C", "B"]);
  });

  it.each([
    ["within the ungrouped habits", false],
    ["out of the ungrouped habits", true],
  ])("neither changes nor returns another user's habits when one moves %s", async (_where, intoGroup) => {
    const stranger = h.state.stranger.userId;
    for (const name of ["Private 1", "Private 2"]) await createHabit(stranger, { name });
    await pool.query("UPDATE habits SET order_value = order_value + 7 WHERE user_id = $1", [stranger]);
    const before = await listHabits(stranger);
    const a = await add("A");
    const b = await add("B");
    const groupId = intoGroup ? (await createGroup(userId(), "Morning")).id : null;

    const { reordered } = await move(b.id, 0, null, groupId);

    expect(reordered.map((habit) => habit.id)).toEqual([a.id]);
    expect(await listHabits(stranger)).toEqual(before);
  });

  it("nests, reorders and promotes a sub-habit", async () => {
    const group = await createGroup(userId(), "Morning");
    const parent = await add("Parent");
    await toggleCompletion(userId(), parent.id, DAY, true);
    const sibling = await add("Sibling", { parentId: parent.id });
    const loose = await add("Loose", { groupId: group.id });

    await move(loose.id, 0, parent.id);
    expect(await find(loose.id)).toMatchObject({ parentId: parent.id, groupId: null, completions: [DAY] });
    expect((await find(loose.id)).orderValue).toBeLessThan((await find(sibling.id)).orderValue);

    await move(loose.id, 1, parent.id);
    expect((await find(loose.id)).orderValue).toBeGreaterThan((await find(sibling.id)).orderValue);

    await move(loose.id, 0, null, group.id);
    expect(await find(loose.id)).toMatchObject({ parentId: null, groupId: group.id });
  });

  it("moves a parent into a group with its sub-habits still attached", async () => {
    const group = await createGroup(userId(), "Morning");
    const parent = await add("Parent");
    const child = await add("Child", { parentId: parent.id });

    await move(parent.id, 0, null, group.id);

    expect(await find(parent.id)).toMatchObject({ groupId: group.id });
    expect(await find(child.id)).toMatchObject({ parentId: parent.id, groupId: null });
  });

  it("leaves the habit where it was when a move fails partway", async () => {
    const parent = await add("Parent");
    const loose = await add("Loose");
    await failNextTransactionOn(/UPDATE habits SET order_value/);

    await expect(move(loose.id, 0, parent.id)).rejects.toThrow("injected failure");

    expect(await find(loose.id)).toMatchObject({ parentId: null, orderValue: loose.orderValue });
  });

  it("rejects invalid moves", async () => {
    const parent = await add("Parent");
    const child = await add("Child", { parentId: parent.id });
    const other = await add("Other");

    await expect(move(other.id, -1)).rejects.toMatchObject(invalid);
    await expect(move(other.id, 0, other.id)).rejects.toMatchObject(invalid);
    await expect(move(parent.id, 0, other.id)).rejects.toMatchObject(invalid);
    await expect(move(other.id, 0, child.id)).rejects.toMatchObject(invalid);
  });
});

describe("habit groups", () => {
  it("announces created and updated habits and groups", async () => {
    const group = await createGroup(userId(), "Morning");
    const habit = await add("Stretch");
    await updateGroup(userId(), group.id, { name: "Evening" });
    await updateHabit(userId(), habit.id, { name: "Yoga" });

    for (const [id, entityType] of [[group.id, "habit_group"], [habit.id, "habit"]]) {
      for (const eventType of ["created", "updated"]) {
        await vi.waitFor(() => expect(h.eventsFor(id)).toContainEqual(expect.objectContaining({ entityType, eventType })));
      }
    }
  });

  it("creates, reorders and edits icons", async () => {
    const morning = await createGroup(userId(), "Morning");
    await createGroup(userId(), "Noon");
    const evening = await createGroup(userId(), "Evening");

    await moveHabitGroup(userId(), evening.id, { position: 1 });
    expect((await listGroups(userId())).map((g) => g.name)).toEqual(["Morning", "Evening", "Noon"]);

    await expect(updateGroup(userId(), morning.id, { icon: "🌿" })).resolves.toMatchObject({ icon: "🌿" });
    await expect(updateGroup(userId(), morning.id, { icon: null })).resolves.toMatchObject({ icon: null });
    await expect(updateGroup(userId(), morning.id, { icon: " " })).rejects.toMatchObject(invalid);
    await expect(createGroup(userId(), "  ")).rejects.toMatchObject(invalid);
    await expect(moveHabitGroup(userId(), evening.id, { position: -1 })).rejects.toMatchObject(invalid);
  });

  it("ungroups habits instead of deleting them with the group", async () => {
    const group = await createGroup(userId(), "Morning");
    const habit = await add("Stretch", { groupId: group.id });

    await deleteGroup(userId(), group.id);

    expect(await listGroups(userId())).toEqual([]);
    expect(await find(habit.id)).toMatchObject({ groupId: null });
  });
});
