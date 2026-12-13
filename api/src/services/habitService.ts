import type { PoolClient } from "pg";
import pool from "../db/pool.js";
import { AppError } from "../utils/AppError.js";
import { recordActivity } from "./activityService.js";
import { runMutation } from "./mutationRunner.js";
import { buildEvent, publishEvent } from "./syncService.js";
import type { Mutation } from "../types/mutation.js";
import type {
  CompletionResult,
  CreateHabitInput,
  Habit,
  HabitEntityType,
  HabitGroup,
  HabitGroupRow,
  HabitRow,
  MoveHabitGroupInput,
  MoveHabitGroupResult,
  MoveHabitInput,
  MoveHabitResult,
  UpdateHabitGroupInput,
  UpdateHabitInput,
} from "../types/habit.js";

export type {
  CompletionResult,
  CreateHabitInput,
  Habit,
  HabitGroup,
  MoveHabitGroupInput,
  MoveHabitGroupResult,
  MoveHabitInput,
  MoveHabitResult,
  UpdateHabitGroupInput,
  UpdateHabitInput,
};

function formatHabit(row: HabitRow, completions: string[] = []): Habit {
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

function formatGroup(row: HabitGroupRow): HabitGroup {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon ?? null,
    orderValue: row.order_value,
  };
}

function emit(tx: Mutation, userId: string, entityType: HabitEntityType, eventType: "created" | "updated" | "deleted", entityId: string, payload?: unknown) {
  tx.emit({ entityType, eventType, entityId, userId, payload });
}

/** For the two moves, whose own transaction has already committed. */
function publishCommitted(userId: string, entityType: HabitEntityType, entityId: string, payload: unknown) {
  publishEvent(
    buildEvent({ entityType, eventType: "updated", entityId, userId, payload }),
  ).catch((err) => console.error("[sync] publish failed", err));
}

/** Habits belong to no collection, so their history is visible to the owner only. */
function activity(userId: string, entityType: "habit" | "habit_group", eventType: string, entityId: string, title: string, details: object = {}) {
  return { userId, collectionId: null, entityType, entityId, eventType, afterData: { title, ...details } };
}

function validationError(field: string, message: string): AppError {
  return new AppError({
    code: "VALIDATION_ERROR",
    message: "Validation failed",
    statusCode: 400,
    details: [{ field, message }],
  });
}

function validateName(name: unknown): string {
  if (typeof name !== "string" || name.trim().length === 0 || name.trim().length > 100) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: "name must be a non-empty string of at most 100 characters",
      statusCode: 400,
    });
  }
  return name.trim();
}

function validateGroupIcon(icon: unknown): string | null {
  if (icon === null) return null;
  if (typeof icon !== "string" || icon.trim().length === 0 || [...icon.trim()].length > 16) {
    throw validationError("icon", "icon must be null or a non-empty string of at most 16 characters");
  }
  return icon.trim();
}

async function getOwnedHabit(userId: string, habitId: string): Promise<HabitRow> {
  const result = await pool.query(`SELECT * FROM habits WHERE id = $1 AND user_id = $2`, [habitId, userId]);
  if (result.rows.length === 0) {
    throw new AppError({ code: "NOT_FOUND", message: "Habit not found", statusCode: 404 });
  }
  return result.rows[0] as HabitRow;
}

async function getOwnedGroup(userId: string, groupId: string): Promise<HabitGroupRow> {
  const result = await pool.query(`SELECT * FROM habit_groups WHERE id = $1 AND user_id = $2`, [groupId, userId]);
  if (result.rows.length === 0) {
    throw new AppError({ code: "NOT_FOUND", message: "Habit group not found", statusCode: 404 });
  }
  return result.rows[0] as HabitGroupRow;
}

async function hasChildren(habitId: string): Promise<boolean> {
  const result = await pool.query(`SELECT 1 FROM habits WHERE parent_id = $1 LIMIT 1`, [habitId]);
  return result.rows.length > 0;
}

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

/**
 * Completed dates for the given habits, keyed by habit.
 *
 * Every path that hands a habit back to a client goes through here: a habit
 * returned with an empty completion list reads to the client as a habit with no
 * completions, and a structural response has no business saying that.
 */
async function completionsFor(habitIds: string[]): Promise<Map<string, string[]>> {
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

function validateMoveHabitInput(input: MoveHabitInput): void {
  if (!input || typeof input !== "object") {
    throw validationError("body", "Move input is required");
  }
  if (input.parentId !== null && typeof input.parentId !== "string") {
    throw validationError("parentId", "Parent id must be a string or null");
  }
  if (input.groupId !== null && typeof input.groupId !== "string") {
    throw validationError("groupId", "Group id must be a string or null");
  }
  if (!Number.isInteger(input.position) || input.position < 0) {
    throw validationError("position", "Position must be a non-negative integer");
  }
}

type Client = PoolClient;

/** Place `movedHabitId` at `position` among its new siblings, gap-numbered. Returns every other sibling id. */
async function renumberHabitScope(
  client: Client,
  opts: { parentId: string | null; groupId: string | null; movedHabitId: string; position: number },
): Promise<string[]> {
  const where = opts.parentId !== null ? `parent_id = $1` : `parent_id IS NULL AND group_id IS NOT DISTINCT FROM $1`;
  const scopeParam = opts.parentId !== null ? opts.parentId : opts.groupId;
  const siblingsResult = await client.query(
    `SELECT id FROM habits WHERE ${where} AND id != $2 ORDER BY order_value ASC, created_at ASC FOR UPDATE`,
    [scopeParam, opts.movedHabitId],
  );
  const ids = (siblingsResult.rows as { id: string }[]).map((r) => r.id);
  ids.splice(Math.min(opts.position, ids.length), 0, opts.movedHabitId);

  for (let i = 0; i < ids.length; i++) {
    await client.query(`UPDATE habits SET order_value = $1, updated_at = NOW() WHERE id = $2`, [i * 1000, ids[i]]);
  }
  return ids.filter((id) => id !== opts.movedHabitId);
}

/** Close gaps left in a scope a habit moved out of, preserving relative order. Returns every affected id. */
async function normalizeHabitScope(
  client: Client,
  opts: { parentId: string | null; groupId: string | null },
): Promise<string[]> {
  const where = opts.parentId !== null ? `parent_id = $1` : `parent_id IS NULL AND group_id IS NOT DISTINCT FROM $1`;
  const scopeParam = opts.parentId !== null ? opts.parentId : opts.groupId;
  const result = await client.query(
    `SELECT id FROM habits WHERE ${where} ORDER BY order_value ASC, created_at ASC FOR UPDATE`,
    [scopeParam],
  );
  const ids = (result.rows as { id: string }[]).map((r) => r.id);
  for (let i = 0; i < ids.length; i++) {
    await client.query(`UPDATE habits SET order_value = $1, updated_at = NOW() WHERE id = $2`, [i * 1000, ids[i]]);
  }
  return ids;
}

export async function moveHabit(userId: string, habitId: string, input: MoveHabitInput): Promise<MoveHabitResult> {
  validateMoveHabitInput(input);

  const habit = await getOwnedHabit(userId, habitId);

  if (input.parentId === habitId) {
    throw validationError("parentId", "a habit cannot be its own parent");
  }

  const client = await pool.connect();
  let reorderedIds: string[];
  let reordered: Habit[] = [];
  try {
    await client.query("BEGIN");

    // Lock the moved habit for the duration so a concurrent move touching the
    // same row cannot interleave its renumbering with this one.
    await client.query(`SELECT id FROM habits WHERE id = $1 FOR UPDATE`, [habitId]);

    let destParent: HabitRow | null = null;
    if (input.parentId !== null) {
      const parentResult = await client.query(
        `SELECT * FROM habits WHERE id = $1 AND user_id = $2 FOR UPDATE`,
        [input.parentId, userId],
      );
      if (parentResult.rows.length === 0) {
        throw new AppError({ code: "NOT_FOUND", message: "Habit not found", statusCode: 404 });
      }
      destParent = parentResult.rows[0] as HabitRow;
      if (destParent.parent_id !== null) {
        throw validationError("parentId", "sub-habits cannot have sub-habits of their own");
      }
      const childrenResult = await client.query(`SELECT 1 FROM habits WHERE parent_id = $1 LIMIT 1`, [habitId]);
      if (childrenResult.rows.length > 0) {
        throw validationError("parentId", "a habit with sub-habits cannot become a sub-habit");
      }
    }

    // A child belongs to its parent's group implicitly, so a reparent always
    // clears any explicit group.
    const destGroupId = destParent ? null : input.groupId;
    if (destGroupId !== null) {
      const groupResult = await client.query(`SELECT id FROM habit_groups WHERE id = $1 AND user_id = $2`, [
        destGroupId,
        userId,
      ]);
      if (groupResult.rows.length === 0) {
        throw new AppError({ code: "NOT_FOUND", message: "Habit group not found", statusCode: 404 });
      }
    }

    const becomingSubHabit = habit.parent_id === null && input.parentId !== null;

    await client.query(
      `UPDATE habits SET parent_id = $1, group_id = $2, updated_at = NOW() WHERE id = $3`,
      [input.parentId, destGroupId, habitId],
    );

    // Mirror createHabit's seeding: a habit that just became a sub-habit
    // inherits the days its new parent already has, so those days stay full
    // instead of dropping the moment the parent starts deriving from children.
    if (becomingSubHabit) {
      await client.query(
        `INSERT INTO habit_completions (habit_id, completed_date)
         SELECT $1, completed_date FROM habit_completions WHERE habit_id = $2
         ON CONFLICT (habit_id, completed_date) DO NOTHING`,
        [habitId, input.parentId],
      );
    }

    reorderedIds = await renumberHabitScope(client, {
      parentId: input.parentId,
      groupId: destGroupId,
      movedHabitId: habitId,
      position: input.position,
    });

    const sourceDiffers =
      (habit.parent_id ?? null) !== (input.parentId ?? null) || (habit.group_id ?? null) !== (destGroupId ?? null);
    if (sourceDiffers) {
      const sourceIds = await normalizeHabitScope(client, { parentId: habit.parent_id, groupId: habit.group_id });
      reorderedIds = [...reorderedIds, ...sourceIds];
    }

    const uniqueReorderedIds = [...new Set(reorderedIds)].filter((id) => id !== habitId);
    if (uniqueReorderedIds.length > 0) {
      const reorderedResult = await client.query(`SELECT * FROM habits WHERE id = ANY($1)`, [uniqueReorderedIds]);
      reordered = (reorderedResult.rows as HabitRow[]).map((r) => formatHabit(r));
    }

    await recordActivity(client, activity(userId, "habit", "habit_moved", habitId, habit.name, {
      parentId: input.parentId, groupId: destGroupId, position: input.position,
    }));
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  const movedResult = await pool.query(
    `SELECT * FROM habits WHERE id = $1 OR parent_id = $1 ORDER BY created_at ASC`,
    [habitId],
  );
  const movedRows = movedResult.rows as HabitRow[];

  // A move changes where a habit sits, never what it has been completed on. The
  // client merges this response over its own copy, so returning bare rows would
  // read as "no completions" and blank the marks until the next full fetch.
  const byHabit = await completionsFor([...movedRows.map((r) => r.id), ...reordered.map((h) => h.id)]);
  const moved = movedRows.map((r) => formatHabit(r, byHabit.get(r.id) ?? []));
  reordered = reordered.map((h) => ({ ...h, completions: byHabit.get(h.id) ?? [] }));

  const root = moved.find((h) => h.id === habitId);
  publishCommitted(userId, "habit", habitId, {
    ...root,
    affectedIds: [...moved.map((h) => h.id), ...reordered.map((h) => h.id)],
  });

  return { moved, reordered };
}

function validateMoveGroupInput(input: MoveHabitGroupInput): void {
  if (!input || typeof input !== "object" || !Number.isInteger(input.position) || input.position < 0) {
    throw validationError("position", "Position must be a non-negative integer");
  }
}

export async function moveHabitGroup(
  userId: string,
  groupId: string,
  input: MoveHabitGroupInput,
): Promise<MoveHabitGroupResult> {
  validateMoveGroupInput(input);
  const moving = await getOwnedGroup(userId, groupId);

  const client = await pool.connect();
  let reordered: HabitGroup[];
  try {
    await client.query("BEGIN");

    const siblingsResult = await client.query(
      `SELECT id FROM habit_groups WHERE user_id = $1 AND id != $2 ORDER BY order_value ASC, created_at ASC FOR UPDATE`,
      [userId, groupId],
    );
    const ids = (siblingsResult.rows as { id: string }[]).map((r) => r.id);
    ids.splice(Math.min(input.position, ids.length), 0, groupId);

    for (let i = 0; i < ids.length; i++) {
      await client.query(`UPDATE habit_groups SET order_value = $1, updated_at = NOW() WHERE id = $2`, [
        i * 1000,
        ids[i],
      ]);
    }

    const groupsResult = await client.query(`SELECT * FROM habit_groups WHERE id = ANY($1)`, [ids]);
    reordered = (groupsResult.rows as HabitGroupRow[]).map(formatGroup);

    await recordActivity(client, activity(userId, "habit_group", "group_moved", groupId, moving.name, { position: input.position }));
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  publishCommitted(userId, "habit_group", groupId, { affectedIds: reordered.map((g) => g.id) });

  return { reordered };
}
