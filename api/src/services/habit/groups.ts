import pool from "../../db/pool.js";
import { AppError } from "../../utils/AppError.js";
import { runMutation } from "../mutationRunner.js";
import type { HabitGroup, HabitGroupRow, UpdateHabitGroupInput } from "../../types/habit.js";
import { formatGroup, emit, activity, validateName, validateGroupIcon, getOwnedGroup } from "./common.js";

export async function listGroups(userId: string): Promise<HabitGroup[]> {
  const result = await pool.query(
    `SELECT * FROM habit_groups WHERE user_id = $1 AND archived_at IS NULL ORDER BY order_value, created_at`,
    [userId],
  );
  return (result.rows as HabitGroupRow[]).map(formatGroup);
}

export async function createGroup(userId: string, name: string): Promise<HabitGroup> {
  const validName = validateName(name);
  return runMutation(async (tx) => {
    const result = await tx.client.query(
      `INSERT INTO habit_groups (user_id, name, order_value)
       VALUES ($1, $2, COALESCE((SELECT MAX(order_value) + 1 FROM habit_groups WHERE user_id = $1), 0))
       RETURNING *`,
      [userId, validName],
    );
    const group = formatGroup(result.rows[0] as HabitGroupRow);
    await tx.recordActivity(activity(userId, "habit_group", "group_created", group.id, group.name));
    emit(tx, userId, "habit_group", "created", group.id, group);
    return group;
  });
}

export async function updateGroup(userId: string, groupId: string, updates: UpdateHabitGroupInput): Promise<HabitGroup> {
  const setClauses: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (updates.name !== undefined) {
    setClauses.push(`name = $${paramIndex++}`);
    values.push(validateName(updates.name));
  }
  if (updates.icon !== undefined) {
    setClauses.push(`icon = $${paramIndex++}`);
    values.push(validateGroupIcon(updates.icon));
  }
  if (updates.orderValue !== undefined) {
    if (typeof updates.orderValue !== "number" || !Number.isInteger(updates.orderValue)) {
      throw new AppError({ code: "VALIDATION_ERROR", message: "orderValue must be an integer", statusCode: 400 });
    }
    setClauses.push(`order_value = $${paramIndex++}`);
    values.push(updates.orderValue);
  }

  if (setClauses.length === 0) {
    return formatGroup(await getOwnedGroup(userId, groupId));
  }

  setClauses.push(`updated_at = NOW()`);
  values.push(groupId, userId);
  return runMutation(async (tx) => {
    const result = await tx.client.query(
      `UPDATE habit_groups SET ${setClauses.join(", ")} WHERE id = $${paramIndex++} AND user_id = $${paramIndex} RETURNING *`,
      values,
    );

    if (result.rows.length === 0) {
      throw new AppError({ code: "NOT_FOUND", message: "Habit group not found", statusCode: 404 });
    }

    const group = formatGroup(result.rows[0] as HabitGroupRow);
    await tx.recordActivity(activity(userId, "habit_group", "group_updated", group.id, group.name, { changes: updates }));
    emit(tx, userId, "habit_group", "updated", group.id, group);
    return group;
  });
}

// Habits in the group are ungrouped by the ON DELETE SET NULL foreign key, not deleted.
export async function deleteGroup(userId: string, groupId: string): Promise<void> {
  await runMutation(async (tx) => {
    const result = await tx.client.query(
      `DELETE FROM habit_groups WHERE id = $1 AND user_id = $2 RETURNING id, name`,
      [groupId, userId],
    );
    if (result.rows.length === 0) {
      throw new AppError({ code: "NOT_FOUND", message: "Habit group not found", statusCode: 404 });
    }
    await tx.recordActivity(activity(userId, "habit_group", "group_deleted", groupId, result.rows[0].name));
    emit(tx, userId, "habit_group", "deleted", groupId);
  });
}

export async function archiveHabitGroup(userId: string, groupId: string): Promise<void> {
  await runMutation(async (tx) => {
    const result = await tx.client.query(
      `UPDATE habit_groups SET archived_at = NOW() WHERE id = $1 AND user_id = $2 AND archived_at IS NULL RETURNING id, name`,
      [groupId, userId],
    );
    if (result.rows.length === 0) {
      throw new AppError({ code: "NOT_FOUND", message: "Habit group not found", statusCode: 404 });
    }
    await tx.recordActivity(activity(userId, "habit_group", "group_archived", groupId, result.rows[0].name));
    emit(tx, userId, "habit_group", "deleted", groupId);

    const habitsResult = await tx.client.query(
      `UPDATE habits SET archived_at = NOW()
       WHERE user_id = $2 AND archived_at IS NULL
         AND (group_id = $1 OR parent_id IN (SELECT id FROM habits WHERE group_id = $1 AND user_id = $2))
       RETURNING id`,
      [groupId, userId],
    );
    for (const row of habitsResult.rows as { id: string }[]) {
      emit(tx, userId, "habit", "deleted", row.id);
    }
  });
}
