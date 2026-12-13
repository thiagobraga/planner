import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  archiveHabit,
  archiveHabitGroup,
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
} from "../../services/habitService.js";
import { addDaysISO } from "../../services/viewService.js";
import type { McpAuthContext } from "../../types/mcp.js";
import { confirmName, END_OF_LIST, plural, requireConfirm } from "../confirm.js";
import { resolveDue, resolveHabit, resolveHabitGroup, todayFor, ToolInputError } from "../resolve.js";
import { getUserTimezone, runTool } from "../toolkit.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
const ADD = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;
const EDIT = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const REMOVE = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false } as const;

const habitRef = z.string().min(1).describe("Habit name or id");
const groupRef = z.string().min(1).describe("Habit group name or id");
const position = z.number().int().min(0).optional().describe("Zero-based place among its siblings");

/** Consecutive completed days ending today, or yesterday when today is still open. */
export function currentStreak(completions: Set<string>, today: string): number {
  let day = completions.has(today) ? today : addDaysISO(today, -1);
  let streak = 0;
  while (completions.has(day)) {
    streak++;
    day = addDaysISO(day, -1);
  }
  return streak;
}

async function findHabit(userId: string, ref: string) {
  const { id } = await resolveHabit(userId, ref);
  const habits = await listHabits(userId);
  return { habit: habits.find((h) => h.id === id)!, habits };
}

export function registerHabitReadTools(server: McpServer, ctx: McpAuthContext): void {
  server.registerTool(
    "list_habits",
    {
      title: "Habits",
      description: "Habits with whether they are done today, completions in the last 7 days, the current streak, their group or parent habit, and the habit groups.",
      annotations: READ_ONLY,
    },
    () =>
      runTool(async () => {
        const [habits, groups, timeZone] = await Promise.all([
          listHabits(ctx.userId),
          listGroups(ctx.userId),
          getUserTimezone(ctx.userId),
        ]);
        if (habits.length === 0 && groups.length === 0) return "No habits.";
        const today = todayFor(timeZone, ctx.now());
        const lastWeek = Array.from({ length: 7 }, (_, i) => addDaysISO(today, -i));
        const habitNames = new Map(habits.map((h) => [h.id, h.name]));
        const groupNames = new Map(groups.map((g) => [g.id, g.name]));
        const lines = habits.map((habit) => {
          const done = new Set(habit.completions);
          const week = lastWeek.filter((d) => done.has(d)).length;
          const parts = [
            `- [${done.has(today) ? "x" : " "}] ${habit.name}`,
            `${week}/7 this week`,
            `streak ${currentStreak(done, today)}`,
            habit.parentId ? `sub-habit of ${habitNames.get(habit.parentId)}` : null,
            habit.groupId && groupNames.has(habit.groupId) ? `group ${groupNames.get(habit.groupId)}` : null,
            `id:${habit.id}`,
          ];
          return parts.filter(Boolean).join(" · ");
        });
        if (groups.length > 0) {
          lines.push("Groups:", ...groups.map((g) => `- ${g.name}${g.icon ? ` ${g.icon}` : ""} · id:${g.id}`));
        }
        return lines.join("\n");
      }),
  );

  server.registerTool(
    "get_habit_history",
    {
      title: "Habit history",
      description: "The days a habit was completed in a date range (default the last 30 days). For a habit with sub-habits, the days all of them were done.",
      inputSchema: {
        habit: habitRef,
        from: z.string().optional().describe("YYYY-MM-DD"),
        to: z.string().optional().describe("YYYY-MM-DD; defaults to today"),
      },
      annotations: READ_ONLY,
    },
    ({ habit, from, to }) =>
      runTool(async () => {
        const timeZone = await getUserTimezone(ctx.userId);
        const day = (value: string) => resolveDue(value, timeZone, ctx.now()).dueDate;
        const end = to ? day(to) : todayFor(timeZone, ctx.now());
        const start = from ? day(from) : addDaysISO(end, -29);
        const found = await findHabit(ctx.userId, habit);
        const children = found.habits.filter((h) => h.parentId === found.habit.id);
        const [first, ...rest] = children.length > 0 ? children : [found.habit];
        const dates = first!.completions
          .filter((date) => date >= start && date <= end && rest.every((h) => h.completions.includes(date)))
          .sort();
        return `${found.habit.name}, ${start} to ${end}: ${plural(dates.length, "day")} done.${dates.length ? `\n${dates.join(", ")}` : ""}`;
      }),
  );
}

export function registerHabitWriteTools(server: McpServer, ctx: McpAuthContext): void {
  server.registerTool(
    "log_habit",
    {
      title: "Log habit",
      description: "Mark a habit done (or not done) for a day, default today. Accepts the habit name or id.",
      inputSchema: {
        habit: habitRef,
        date: z.string().optional().describe("YYYY-MM-DD; defaults to today in the user's timezone"),
        done: z.boolean().default(true),
      },
      annotations: EDIT,
    },
    ({ habit, date, done }) =>
      runTool(async () => {
        const timeZone = await getUserTimezone(ctx.userId);
        const ref = await resolveHabit(ctx.userId, habit);
        const day = date ? resolveDue(date, timeZone, ctx.now()).dueDate : todayFor(timeZone, ctx.now());
        await toggleCompletion(ctx.userId, ref.id, day, done);
        return `${ref.name}: marked ${done ? "done" : "not done"} for ${day}.`;
      }),
  );

  server.registerTool(
    "create_habit",
    {
      title: "Create habit",
      description: "Add a habit, optionally inside a habit group or as a sub-habit (one level only).",
      inputSchema: {
        name: z.string().trim().min(1).max(100),
        group: groupRef.optional(),
        parent: habitRef.optional().describe("Parent habit name or id. A sub-habit takes its parent's group."),
      },
      annotations: ADD,
    },
    ({ name, group, parent }) =>
      runTool(async () => {
        if (group !== undefined && parent !== undefined) throw new ToolInputError("Pass either group or parent.");
        const parentId = parent === undefined ? null : (await resolveHabit(ctx.userId, parent)).id;
        const groupId = group === undefined ? null : (await resolveHabitGroup(ctx.userId, group)).id;
        const habit = await createHabit(ctx.userId, { name, parentId, groupId });
        return `Created habit ${habit.name} · id:${habit.id}`;
      }),
  );

  server.registerTool(
    "update_habit",
    {
      title: "Update habit",
      description: "Rename a habit, move it to another group or parent, or reorder it. parent: null promotes a sub-habit; group: null ungroups.",
      inputSchema: {
        habit: habitRef,
        name: z.string().trim().min(1).max(100).optional(),
        group: groupRef.nullable().optional(),
        parent: habitRef.nullable().optional(),
        position,
      },
      annotations: EDIT,
    },
    (args) =>
      runTool(async () => {
        const { habit } = await findHabit(ctx.userId, args.habit);
        if (args.name === undefined && args.group === undefined && args.parent === undefined && args.position === undefined) {
          throw new ToolInputError("Pass a name, group, parent or position.");
        }
        if (args.group !== undefined || args.parent !== undefined || args.position !== undefined) {
          const parentId = args.parent === undefined
            ? habit.parentId
            : args.parent === null ? null : (await resolveHabit(ctx.userId, args.parent)).id;
          if (parentId !== null && args.group !== undefined) {
            throw new ToolInputError("A sub-habit takes its parent's group. Pass parent: null to group it directly.");
          }
          const groupId = args.group === undefined
            ? habit.groupId
            : args.group === null ? null : (await resolveHabitGroup(ctx.userId, args.group)).id;
          const moved = parentId !== habit.parentId || groupId !== habit.groupId;
          if (moved || args.position !== undefined) {
            await moveHabit(ctx.userId, habit.id, { parentId, groupId, position: args.position ?? END_OF_LIST });
          }
        }
        if (args.name !== undefined) await updateHabit(ctx.userId, habit.id, { name: args.name });
        return `Updated habit ${args.name ?? habit.name} · id:${habit.id}`;
      }),
  );

  server.registerTool(
    "archive_habit",
    {
      title: "Archive habit",
      description: "Hide a habit and its sub-habits while keeping their history. Prefer this over delete_habit.",
      inputSchema: { habit: habitRef },
      annotations: REMOVE,
    },
    ({ habit }) =>
      runTool(async () => {
        const ref = await resolveHabit(ctx.userId, habit);
        await archiveHabit(ctx.userId, ref.id);
        return `Archived habit ${ref.name}. Its history is kept.`;
      }),
  );

  server.registerTool(
    "delete_habit",
    {
      title: "Delete habit",
      description: "Permanently delete a habit with its sub-habits and completion history. Use archive_habit to keep history.",
      inputSchema: { habit: habitRef, confirm: confirmName },
      annotations: REMOVE,
    },
    ({ habit, confirm }) =>
      runTool(async () => {
        const found = await findHabit(ctx.userId, habit);
        const children = found.habits.filter((h) => h.parentId === found.habit.id);
        const completions = [found.habit, ...children].reduce((sum, h) => sum + h.completions.length, 0);
        requireConfirm(found.habit.name, confirm, [[children.length, "sub-habit"], [completions, "completion"]]);
        await deleteHabit(ctx.userId, found.habit.id);
        return `Deleted habit ${found.habit.name}.`;
      }),
  );

  server.registerTool(
    "create_habit_group",
    {
      title: "Create habit group",
      description: "Add a group to organize habits, with an optional icon.",
      inputSchema: { name: z.string().trim().min(1).max(100), icon: z.string().trim().min(1).max(16).optional().describe("An emoji") },
      annotations: ADD,
    },
    ({ name, icon }) =>
      runTool(async () => {
        const group = await createGroup(ctx.userId, name);
        if (icon !== undefined) await updateGroup(ctx.userId, group.id, { icon });
        return `Created habit group ${group.name} · id:${group.id}`;
      }),
  );

  server.registerTool(
    "update_habit_group",
    {
      title: "Update habit group",
      description: "Rename a habit group, change its icon (null removes it) or reorder it.",
      inputSchema: {
        group: groupRef,
        name: z.string().trim().min(1).max(100).optional(),
        icon: z.string().trim().min(1).max(16).nullable().optional(),
        position,
      },
      annotations: EDIT,
    },
    (args) =>
      runTool(async () => {
        const ref = await resolveHabitGroup(ctx.userId, args.group);
        if (args.name === undefined && args.icon === undefined && args.position === undefined) {
          throw new ToolInputError("Pass a name, icon or position.");
        }
        if (args.position !== undefined) await moveHabitGroup(ctx.userId, ref.id, { position: args.position });
        if (args.name !== undefined || args.icon !== undefined) {
          await updateGroup(ctx.userId, ref.id, { name: args.name, icon: args.icon });
        }
        return `Updated habit group ${args.name ?? ref.name} · id:${ref.id}`;
      }),
  );

  server.registerTool(
    "archive_habit_group",
    {
      title: "Archive habit group",
      description: "Hide a habit group and every habit in it, keeping their history.",
      inputSchema: { group: groupRef },
      annotations: REMOVE,
    },
    ({ group }) =>
      runTool(async () => {
        const ref = await resolveHabitGroup(ctx.userId, group);
        await archiveHabitGroup(ctx.userId, ref.id);
        return `Archived habit group ${ref.name} and its habits.`;
      }),
  );

  server.registerTool(
    "delete_habit_group",
    {
      title: "Delete habit group",
      description: "Delete a habit group. Its habits are kept and become ungrouped.",
      inputSchema: { group: groupRef },
      annotations: REMOVE,
    },
    ({ group }) =>
      runTool(async () => {
        const ref = await resolveHabitGroup(ctx.userId, group);
        const kept = (await listHabits(ctx.userId)).filter((h) => h.groupId === ref.id).length;
        await deleteGroup(ctx.userId, ref.id);
        return `Deleted habit group ${ref.name}. ${plural(kept, "habit")} ${kept === 1 ? "was" : "were"} ungrouped.`;
      }),
  );
}
