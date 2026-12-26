import type { Pool, PoolClient } from "pg";
import type { TaskFieldValue } from "../../contracts/customField.js";
import pool from "../../db/pool.js";
import type { TaskFieldValueRow } from "../../types/customField.js";
import { resolveFieldLink } from "./link.js";

function formatFieldValue(row: TaskFieldValueRow): TaskFieldValue {
  return {
    id: row.id,
    fieldId: row.field_id,
    userId: row.user_id,
    collectionId: row.collection_id,
    name: row.name,
    icon: row.icon,
    color: row.color,
    value: row.value,
    url: row.url,
    ...resolveFieldLink(row.value, row.url, row.link_template),
  };
}

/** Adds each task's custom field values, by field name and then in the order they were added, in one query for the whole list. */
export async function attachFields<T extends { id: string }>(
  items: T[],
  db: Pool | PoolClient = pool,
): Promise<(T & { fields: TaskFieldValue[] })[]> {
  if (items.length === 0) return [];

  const { rows } = await db.query<TaskFieldValueRow>(
    `SELECT v.id, v.task_id, v.field_id, v.value, v.url, f.user_id, f.collection_id, f.name, f.icon, f.color, f.link_template
     FROM task_field_values v
     INNER JOIN custom_fields f ON f.id = v.field_id
     WHERE v.task_id = ANY($1::uuid[])
     ORDER BY LOWER(f.name), f.id, v.created_at, v.id`,
    [items.map((item) => item.id)],
  );

  const byTaskId = new Map<string, TaskFieldValue[]>();
  for (const row of rows) {
    const fields = byTaskId.get(row.task_id) ?? [];
    fields.push(formatFieldValue(row));
    byTaskId.set(row.task_id, fields);
  }
  return items.map((item) => ({ ...item, fields: byTaskId.get(item.id) ?? [] }));
}
