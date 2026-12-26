import type { PoolClient } from "pg";
import { v4 as uuidv4 } from "uuid";
import pool from "../../db/pool.js";
import type { CustomFieldRow, FieldValueInput, TaskFieldChange } from "../../types/customField.js";
import type { TaskRow } from "../../types/task.js";
import { AppError } from "../../utils/AppError.js";
import { UUID_RE } from "../document/schema.js";
import { runMutation } from "../mutationRunner.js";
import { getAccessibleTask } from "../task/access.js";
import { attachLabelsAndFields } from "../task/attach.js";
import { taskEvent } from "../task/events.js";
import { formatTask } from "../task/format.js";
import { validationError } from "../task/validation.js";
import { fieldNotFound, USABLE_FIELD } from "./access.js";
import { planChange, valueNotFound, type StoredValue } from "./plan.js";
import { MAX_VALUES_PER_FIELD } from "./validate.js";

/**
 * The fields being changed, held until the transaction ends. Call it before
 * locking or inserting the task: deleting a collection locks its fields and
 * then its tasks, and the other way round the two would deadlock.
 */
export async function lockFieldsToSet(
  client: PoolClient,
  userId: string,
  changes: TaskFieldChange[],
): Promise<Map<string, CustomFieldRow>> {
  const ids = [...new Set(changes.map((change) => change.fieldId))];
  if (ids.length === 0) return new Map();
  if (!ids.every((id) => UUID_RE.test(id))) throw fieldNotFound();
  const { rows } = await client.query<CustomFieldRow>(
    `SELECT f.* FROM custom_fields f WHERE f.id = ANY($2::uuid[]) AND ${USABLE_FIELD} ORDER BY f.id FOR SHARE OF f`,
    [userId, ids],
  );
  if (rows.length !== ids.length) throw fieldNotFound();
  return new Map(rows.map((row) => [row.id, row]));
}

/** Applies the changes, at most one per field, to a task the transaction holds, and returns what changed. */
export async function writeTaskFields(
  client: PoolClient,
  task: Pick<TaskRow, "id" | "collection_id">,
  fields: Map<string, CustomFieldRow>,
  changes: TaskFieldChange[],
): Promise<{ name: string; value: string | null }[]> {
  if (changes.length === 0) return [];
  const { rows } = await client.query<StoredValue>(
    "SELECT id, field_id, value, url FROM task_field_values WHERE task_id = $1 ORDER BY created_at, id",
    [task.id],
  );

  const written: { name: string; value: string | null }[] = [];
  for (const change of changes) {
    const field = fields.get(change.fieldId)!;
    const current = rows.filter((row) => row.field_id === change.fieldId);
    const { added, edited, removed } = planChange(change, current);
    if (added.length > 0 && current.length === 0 && field.user_id === null && field.collection_id !== task.collection_id) {
      throw validationError("fieldId", `"${field.name}" belongs to another collection`);
    }
    if (added.length > 0 && current.length + added.length > MAX_VALUES_PER_FIELD) {
      throw validationError("value", `A task can have at most ${MAX_VALUES_PER_FIELD} values of one field`);
    }

    for (const { id } of removed) {
      await client.query("DELETE FROM task_field_values WHERE id = $1", [id]);
      written.push({ name: field.name, value: null });
    }
    for (const { id, value, url } of edited) {
      await client.query("UPDATE task_field_values SET value = $2, url = $3, updated_at = NOW() WHERE id = $1", [id, value, url]);
      written.push({ name: field.name, value });
    }
    for (const { id = uuidv4(), value, url } of added) {
      // NOW() is the same for the whole transaction, and values are listed in the order they were added.
      const inserted = await client.query(
        `INSERT INTO task_field_values (id, task_id, field_id, value, url, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, clock_timestamp(), clock_timestamp()) ON CONFLICT (id) DO NOTHING`,
        [id, task.id, field.id, value, url],
      );
      if (inserted.rowCount === 0) {
        throw new AppError({ code: "CONFLICT", message: "This value id is already in use", statusCode: 409 });
      }
      written.push({ name: field.name, value });
    }
  }
  return written;
}

/** Changes the given fields, leaving the task's other fields as they are, and returns the updated task. */
export async function setTaskFields(taskId: string, userId: string, changes: TaskFieldChange[]) {
  if (!UUID_RE.test(taskId)) throw new AppError({ code: "NOT_FOUND", message: "Task not found", statusCode: 404 });

  return runMutation(async (tx) => {
    const fields = await lockFieldsToSet(tx.client, userId, changes);
    // Taken in turns, so each event carries what the previous change wrote.
    const row = await getAccessibleTask(taskId, userId, tx.client, { forUpdate: true });
    const written = await writeTaskFields(tx.client, row, fields, changes);
    if (written.length === 0) {
      const [unchanged] = await attachLabelsAndFields([formatTask(row)], tx.client);
      return unchanged;
    }

    const updated = await tx.client.query<TaskRow>("UPDATE tasks SET updated_at = NOW() WHERE id = $1 RETURNING *", [taskId]);
    const [task] = await attachLabelsAndFields([formatTask(updated.rows[0])], tx.client);
    await tx.recordActivity({
      userId,
      collectionId: task.collectionId,
      entityType: "task",
      entityId: taskId,
      eventType: "task_updated",
      afterData: { title: task.title, fields: ["customFields"], customFields: written },
    });
    tx.emit(taskEvent("updated", userId, task));
    return task;
  });
}

/** Changes one value, or removes it with null. Removing one that is already gone changes nothing. */
export async function changeTaskFieldValue(taskId: string, userId: string, valueId: string, to: FieldValueInput | null) {
  if (UUID_RE.test(taskId) && UUID_RE.test(valueId)) {
    const { rows } = await pool.query<{ field_id: string }>(
      "SELECT field_id FROM task_field_values WHERE id = $1 AND task_id = $2",
      [valueId, taskId],
    );
    if (rows[0]) return setTaskFields(taskId, userId, [{ kind: "edit", fieldId: rows[0].field_id, valueId, to }]);
  }
  const unchanged = await setTaskFields(taskId, userId, []);
  if (to !== null) throw valueNotFound();
  return unchanged;
}

/** Locks the fields, so one being deleted right now is left out instead of failing the copy. */
export async function copyTaskFields(client: PoolClient, fromTaskId: string, toTaskId: string): Promise<void> {
  await client.query(
    `INSERT INTO task_field_values (task_id, field_id, value, url, created_at)
     SELECT $2, v.field_id, v.value, v.url, v.created_at
     FROM task_field_values v INNER JOIN custom_fields f ON f.id = v.field_id
     WHERE v.task_id = $1
     FOR KEY SHARE OF f`,
    [fromTaskId, toTaskId],
  );
}
