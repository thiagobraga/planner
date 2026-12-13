import pool from "../db/pool.js";
import { AppError } from "../utils/AppError.js";
import { runMutation } from "./mutationRunner.js";
import type { CompletionResult, CreateHabitInput, Habit, HabitRow, UpdateHabitInput } from "../types/habit.js";
import { formatHabit, emit, activity, validateName, getOwnedHabit, getOwnedGroup, hasChildren, completionsFor } from "./habit/common.js";
export { listGroups, createGroup, updateGroup, deleteGroup, archiveHabitGroup } from "./habit/groups.js";
export { moveHabit, moveHabitGroup } from "./habit/move.js";

// Sub-habits are one level deep: the proposed parent must exist, be owned by the
// same user, and not itself be a child.
async function validateParent(userId: string, parentId: string): Promise<void> {
  const parent = await getOwnedHabit(userId, parentId);
  if (parent.parent_id !== null) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: "sub-habits cannot have sub-habits of their own",
      statusCode: 400,
    });
  }
}

export async function listHabits(userId: string): Promise<Habit[]> {
  const habitsResult = await pool.query(
    `SELECT * FROM habits WHERE user_id = $1 AND archived_at IS NULL ORDER BY order_value, created_at`,
    [userId],
  );
  const rows = habitsResult.rows as HabitRow[];
  if (rows.length === 0) return [];

  const byHabit = await completionsFor(rows.map((r) => r.id));
  return rows.map((r) => formatHabit(r, byHabit.get(r.id) ?? []));
}

export async function createHabit(userId: string, input: CreateHabitInput): Promise<Habit> {
  const validName = validateName(input.name);
  const parentId = input.parentId ?? null;
  // A child belongs to its parent's group implicitly, so it never carries its own.
  const groupId = parentId !== null ? null : (input.groupId ?? null);

  if (parentId !== null) await validateParent(userId, parentId);
  if (groupId !== null) await getOwnedGroup(userId, groupId);

  return runMutation(async (tx) => {
    const result = await tx.client.query(
      `INSERT INTO habits (user_id, name, parent_id, group_id, order_value)
       VALUES ($1, $2, $3, $4, COALESCE((
         SELECT MAX(order_value) + 1 FROM habits
         WHERE user_id = $1 AND parent_id IS NOT DISTINCT FROM $3 AND group_id IS NOT DISTINCT FROM $4
       ), 0))
       RETURNING *`,
      [userId, validName, parentId, groupId],
    );
    const row = result.rows[0] as HabitRow;

    // Days the parent completed while it was still a flat habit stay fully complete.
    // Every sub-habit inherits them - including ones added later - so the parent keeps
    // deriving to "full" on those days instead of silently dropping to empty or half.
    // The parent's own rows are kept as the seed for future sub-habits; they are inert
    // while children exist because a parent's state is always derived.
    let completions: string[] = [];
    if (parentId !== null) {
      const seeded = await tx.client.query(
        `INSERT INTO habit_completions (habit_id, completed_date)
         SELECT $1, completed_date FROM habit_completions WHERE habit_id = $2
         ON CONFLICT (habit_id, completed_date) DO NOTHING
         RETURNING to_char(completed_date, 'YYYY-MM-DD') AS iso`,
        [row.id, parentId],
      );
      completions = (seeded.rows as { iso: string }[]).map((r) => r.iso);
    }

    const habit = formatHabit(row, completions);
    await tx.recordActivity(activity(userId, "habit", "habit_created", habit.id, habit.name));
    emit(tx, userId, "habit", "created", habit.id, habit);
    return habit;
  });
}

export async function updateHabit(userId: string, habitId: string, updates: UpdateHabitInput): Promise<Habit> {
  const setClauses: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (updates.name !== undefined) {
    setClauses.push(`name = $${paramIndex++}`);
    values.push(validateName(updates.name));
  }

  if (updates.parentId !== undefined) {
    if (updates.parentId !== null) {
      if (updates.parentId === habitId) {
        throw new AppError({ code: "VALIDATION_ERROR", message: "a habit cannot be its own parent", statusCode: 400 });
      }
      // Re-parenting a habit that has children would create a third level.
      if (await hasChildren(habitId)) {
        throw new AppError({
          code: "VALIDATION_ERROR",
          message: "a habit with sub-habits cannot become a sub-habit",
          statusCode: 400,
        });
      }
      await validateParent(userId, updates.parentId);
      // Becoming a child clears any group; the parent's group applies instead.
      setClauses.push(`group_id = NULL`);
    }
    setClauses.push(`parent_id = $${paramIndex++}`);
    values.push(updates.parentId);
  }

  if (updates.groupId !== undefined) {
    if (updates.groupId !== null) {
      const target = await getOwnedHabit(userId, habitId);
      const becomingRoot = updates.parentId === null;
      if (target.parent_id !== null && !becomingRoot) {
        throw new AppError({
          code: "VALIDATION_ERROR",
          message: "a sub-habit belongs to its parent's group and cannot be grouped directly",
          statusCode: 400,
        });
      }
      await getOwnedGroup(userId, updates.groupId);
    }
    setClauses.push(`group_id = $${paramIndex++}`);
    values.push(updates.groupId);
  }

  if (updates.orderValue !== undefined) {
    if (typeof updates.orderValue !== "number" || !Number.isInteger(updates.orderValue)) {
      throw new AppError({ code: "VALIDATION_ERROR", message: "orderValue must be an integer", statusCode: 400 });
    }
    setClauses.push(`order_value = $${paramIndex++}`);
    values.push(updates.orderValue);
  }

  if (setClauses.length === 0) {
    const row = await getOwnedHabit(userId, habitId);
    return formatHabit(row, (await completionsFor([habitId])).get(habitId) ?? []);
  }

  setClauses.push(`updated_at = NOW()`);
  values.push(habitId, userId);
  return runMutation(async (tx) => {
    const result = await tx.client.query(
      `UPDATE habits SET ${setClauses.join(", ")} WHERE id = $${paramIndex++} AND user_id = $${paramIndex} RETURNING *`,
      values,
    );

    if (result.rows.length === 0) {
      throw new AppError({ code: "NOT_FOUND", message: "Habit not found", statusCode: 404 });
    }

    const habit = formatHabit(
      result.rows[0] as HabitRow,
      (await completionsFor([habitId])).get(habitId) ?? [],
    );
    await tx.recordActivity(activity(userId, "habit", "habit_updated", habit.id, habit.name, { changes: updates }));
    emit(tx, userId, "habit", "updated", habit.id, habit);
    return habit;
  });
}

export async function deleteHabit(userId: string, habitId: string): Promise<void> {
  await runMutation(async (tx) => {
    const result = await tx.client.query(`DELETE FROM habits WHERE id = $1 AND user_id = $2 RETURNING id, name`, [habitId, userId]);
    if (result.rows.length === 0) {
      throw new AppError({ code: "NOT_FOUND", message: "Habit not found", statusCode: 404 });
    }
    await tx.recordActivity(activity(userId, "habit", "habit_deleted", habitId, result.rows[0].name));
    emit(tx, userId, "habit", "deleted", habitId);
  });
}

export async function archiveHabit(userId: string, habitId: string): Promise<void> {
  const habit = await getOwnedHabit(userId, habitId);

  await runMutation(async (tx) => {
    const result = await tx.client.query(
      `UPDATE habits SET archived_at = NOW() WHERE (id = $1 OR parent_id = $1) AND user_id = $2 AND archived_at IS NULL RETURNING id`,
      [habitId, userId],
    );
    if (result.rows.length === 0) {
      throw new AppError({ code: "NOT_FOUND", message: "Habit not found", statusCode: 404 });
    }

    await tx.recordActivity(activity(userId, "habit", "habit_archived", habitId, habit.name));
    for (const row of result.rows as { id: string }[]) {
      emit(tx, userId, "habit", "deleted", row.id);
    }
  });
}

export async function toggleCompletion(
  userId: string,
  habitId: string,
  date: string,
  isCompleted: boolean,
): Promise<CompletionResult | CompletionResult[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new AppError({ code: "VALIDATION_ERROR", message: "date must be YYYY-MM-DD", statusCode: 400 });
  }
  if (typeof isCompleted !== "boolean") {
    throw new AppError({ code: "VALIDATION_ERROR", message: "isCompleted must be a boolean", statusCode: 400 });
  }

  const habit = await getOwnedHabit(userId, habitId);
  const childrenResult = await pool.query(
    `SELECT id FROM habits WHERE parent_id = $1 AND user_id = $2 ORDER BY order_value, created_at`,
    [habitId, userId],
  );
  const habitIds = childrenResult.rows.length > 0
    ? (childrenResult.rows as { id: string }[]).map((row) => row.id)
    : [habitId];

  const payload = habitIds.map((id) => ({ habitId: id, date, isCompleted }));
  await runMutation(async (tx) => {
    const written = isCompleted
      ? await tx.client.query(
          `INSERT INTO habit_completions (habit_id, completed_date)
           SELECT habit_id, $2::date
           FROM unnest($1::uuid[]) AS completion_habit(habit_id)
           ON CONFLICT (habit_id, completed_date) DO NOTHING
           RETURNING habit_id`,
          [habitIds, date],
        )
      : await tx.client.query(
          `DELETE FROM habit_completions WHERE habit_id = ANY($1::uuid[]) AND completed_date = $2 RETURNING habit_id`,
          [habitIds, date],
        );

    // A retry that changed no row is not history.
    if (written.rows.length > 0) {
      await tx.recordActivity(
        activity(userId, "habit", isCompleted ? "habit_completed" : "habit_uncompleted", habitId, habit.name, { date }),
      );
    }
    for (const completion of payload) {
      emit(tx, userId, "habit_completion", isCompleted ? "created" : "deleted", `${completion.habitId}:${date}`, completion);
    }
  });
  return payload.length === 1 ? payload[0]! : payload;
}
