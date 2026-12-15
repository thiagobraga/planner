import pool from "../../db/pool.js";
import { AppError } from "../../utils/AppError.js";
import { buildEvent, publishEvent } from "../syncService.js";
import type { Mutation } from "../../types/mutation.js";
import type { Habit, HabitEntityType, HabitGroup, HabitGroupRow, HabitRow } from "../../types/habit.js";

export function formatHabit(row: HabitRow, completions: string[] = []): Habit {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parent_id,
    groupId: row.group_id,
    orderValue: row.order_value,
    createdAt: row.created_at,
    completions,
  };
}

export function formatGroup(row: HabitGroupRow): HabitGroup {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon ?? null,
    orderValue: row.order_value,
  };
}

export function emit(tx: Mutation, userId: string, entityType: HabitEntityType, eventType: "created" | "updated" | "deleted", entityId: string, payload?: unknown) {
  tx.emit({ entityType, eventType, entityId, userId, payload });
}

/** For the two moves, whose own transaction has already committed. */
export function publishCommitted(userId: string, entityType: HabitEntityType, entityId: string, payload: unknown) {
  publishEvent(
    buildEvent({ entityType, eventType: "updated", entityId, userId, payload }),
  ).catch((err) => console.error("[sync] publish failed", err));
}

/** Habits belong to no collection, so their history is visible to the owner only. */
export function activity(userId: string, entityType: "habit" | "habit_group", eventType: string, entityId: string, title: string, details: object = {}) {
  return { userId, collectionId: null, entityType, entityId, eventType, afterData: { title, ...details } };
}

export function validationError(field: string, message: string): AppError {
  return new AppError({
    code: "VALIDATION_ERROR",
    message: "Validation failed",
    statusCode: 400,
    details: [{ field, message }],
  });
}

export function validateName(name: unknown): string {
  if (typeof name !== "string" || name.trim().length === 0 || name.trim().length > 100) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: "name must be a non-empty string of at most 100 characters",
      statusCode: 400,
    });
  }
  return name.trim();
}

export function validateGroupIcon(icon: unknown): string | null {
  if (icon === null) return null;
  if (typeof icon !== "string" || icon.trim().length === 0 || [...icon.trim()].length > 16) {
    throw validationError("icon", "icon must be null or a non-empty string of at most 16 characters");
  }
  return icon.trim();
}

export async function getOwnedHabit(userId: string, habitId: string): Promise<HabitRow> {
  const result = await pool.query(`SELECT * FROM habits WHERE id = $1 AND user_id = $2`, [habitId, userId]);
  if (result.rows.length === 0) {
    throw new AppError({ code: "NOT_FOUND", message: "Habit not found", statusCode: 404 });
  }
  return result.rows[0] as HabitRow;
}

export async function getOwnedGroup(userId: string, groupId: string): Promise<HabitGroupRow> {
  const result = await pool.query(`SELECT * FROM habit_groups WHERE id = $1 AND user_id = $2`, [groupId, userId]);
  if (result.rows.length === 0) {
    throw new AppError({ code: "NOT_FOUND", message: "Habit group not found", statusCode: 404 });
  }
  return result.rows[0] as HabitGroupRow;
}

export async function hasChildren(habitId: string): Promise<boolean> {
  const result = await pool.query(`SELECT 1 FROM habits WHERE parent_id = $1 LIMIT 1`, [habitId]);
  return result.rows.length > 0;
}

/**
 * Completed dates for the given habits, keyed by habit.
 *
 * Every path that hands a habit back to a client goes through here: a habit
 * returned with an empty completion list reads to the client as a habit with no
 * completions, and a structural response has no business saying that.
 */
export async function completionsFor(habitIds: string[]): Promise<Map<string, string[]>> {
  const byHabit = new Map<string, string[]>();
  if (habitIds.length === 0) return byHabit;

  const completionsResult = await pool.query(
    `SELECT habit_id, to_char(completed_date, 'YYYY-MM-DD') AS iso
     FROM habit_completions
     WHERE habit_id = ANY($1)`,
    [habitIds],
  );

  for (const row of completionsResult.rows as { habit_id: string; iso: string }[]) {
    const list = byHabit.get(row.habit_id) ?? [];
    list.push(row.iso);
    byHabit.set(row.habit_id, list);
  }
  return byHabit;
}
