import type { PoolClient } from "pg";
import type { CustomFieldRow, TaskFieldChange } from "../../types/customField.js";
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

/** Applies the changes to a task the transaction holds, and returns the ones that changed anything. */
export async function writeTaskFields(
  client: PoolClient,
  task: Pick<TaskRow, "id" | "collection_id">,
  fields: Map<string, CustomFieldRow>,
  changes: TaskFieldChange[],
): Promise<{ name: string; value: string | null }[]> {
  if (changes.length === 0) return [];
  const { rows } = await client.query<{ field_id: string; value: string; url: string | null }>(
    "SELECT field_id, value, url FROM task_field_values WHERE task_id = $1",
    [task.id],
  );
  const current = new Map(rows.map((row) => [row.field_id, row]));

  const written: { name: string; value: string | null }[] = [];
  for (const { fieldId, value, url } of changes) {
    const field = fields.get(fieldId)!;
    const before = current.get(fieldId);
    if (value === null) {
      if (!before) continue;
      await client.query("DELETE FROM task_field_values WHERE task_id = $1 AND field_id = $2", [task.id, fieldId]);
    } else {
      if (!before && field.user_id === null && field.collection_id !== task.collection_id) {
        throw validationError("fieldId", `"${field.name}" belongs to another collection`);
      }
      if (before?.value === value && before.url === url) continue;
      await client.query(
        `INSERT INTO task_field_values (task_id, field_id, value, url) VALUES ($1, $2, $3, $4)
         ON CONFLICT (task_id, field_id) DO UPDATE SET value = EXCLUDED.value, url = EXCLUDED.url, updated_at = NOW()`,
        [task.id, fieldId, value, url],
      );
    }
    written.push({ name: field.name, value });
  }
  return written;
}

/** Sets or clears the given fields, leaving the task's other fields as they are, and returns the updated task. */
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

/** Locks the fields, so one being deleted right now is left out instead of failing the copy. */
export async function copyTaskFields(client: PoolClient, fromTaskId: string, toTaskId: string): Promise<void> {
  await client.query(
    `INSERT INTO task_field_values (task_id, field_id, value, url)
     SELECT $2, v.field_id, v.value, v.url
     FROM task_field_values v INNER JOIN custom_fields f ON f.id = v.field_id
     WHERE v.task_id = $1
     FOR KEY SHARE OF f`,
    [fromTaskId, toTaskId],
  );
}
