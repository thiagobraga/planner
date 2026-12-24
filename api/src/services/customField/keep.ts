import type { PoolClient } from "pg";
import type { CustomFieldRow, CustomFieldScope } from "../../types/customField.js";
import type { Mutation } from "../../types/mutation.js";
import { formatCustomField, isNameTaken, lockScope } from "./access.js";
import { customFieldActivity, customFieldEvent } from "./events.js";
import { MAX_NAME } from "./validate.js";

const MIN_COLLECTION_NAME = 24;

const clip = (text: string, max: number) => [...text].slice(0, max).join("").trimEnd();

/** "PR (Site)", then "PR (Site 2)" and so on, shortened to fit. */
function nameWithCollection(name: string, collectionName: string, attempt: number): string {
  const count = attempt === 1 ? "" : ` ${attempt}`;
  const room = MAX_NAME - [...name].length - " ()".length - count.length;
  const suffix = ` (${clip(collectionName, Math.max(room, MIN_COLLECTION_NAME))}${count})`;
  return clip(name, MAX_NAME - [...suffix].length) + suffix;
}

async function freeName(client: PoolClient, scope: CustomFieldScope, name: string, collectionName: string): Promise<string> {
  let candidate = name;
  for (let attempt = 1; await isNameTaken(client, scope, candidate); attempt++) {
    candidate = nameWithCollection(name, collectionName, attempt);
  }
  return candidate;
}

/** The collection and everything nested in it. */
export async function collectionSubtree(client: PoolClient, collectionId: string): Promise<string[]> {
  const { rows } = await client.query<{ id: string }>(
    `WITH RECURSIVE subtree AS (
       SELECT id FROM collections WHERE id = $1
       UNION ALL
       SELECT c.id FROM collections c INNER JOIN subtree s ON c.parent_id = s.id
     )
     SELECT id FROM subtree`,
    [collectionId],
  );
  return rows.map((row) => row.id);
}

/**
 * Holds back anyone setting a value (`lockFieldsToSet`) until these collections
 * are gone. Weaker than FOR UPDATE so that completing a repeating task, which
 * copies values while holding the task, cannot deadlock with the delete.
 */
export async function lockCollectionFields(client: PoolClient, collectionIds: string[]): Promise<void> {
  await client.query(
    "SELECT id FROM custom_fields WHERE collection_id = ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE",
    [collectionIds],
  );
}

/**
 * Makes fields of these collections personal fields of their owner when a task
 * elsewhere still uses them. Call it once the collections' own tasks are
 * deleted: by then a task that was being moved out has settled in its new place.
 */
export async function keepFieldsUsedElsewhere(tx: Mutation, collectionIds: string[], ownerId: string): Promise<void> {
  const { rows } = await tx.client.query<CustomFieldRow & { collection_name: string }>(
    `SELECT f.*, c.name AS collection_name
     FROM custom_fields f
     INNER JOIN collections c ON c.id = f.collection_id
     WHERE f.collection_id = ANY($1::uuid[])
       AND EXISTS (
         SELECT 1 FROM task_field_values v
         INNER JOIN tasks t ON t.id = v.task_id
         WHERE v.field_id = f.id AND t.collection_id <> ALL($1::uuid[]))
     ORDER BY LOWER(f.name), f.id`,
    [collectionIds],
  );
  if (rows.length === 0) return;

  const personal: CustomFieldScope = { column: "user_id", id: ownerId };
  await lockScope(tx.client, personal);
  for (const row of rows) {
    const name = await freeName(tx.client, personal, row.name, row.collection_name);
    const updated = await tx.client.query<CustomFieldRow>(
      `UPDATE custom_fields SET user_id = $2, collection_id = NULL, name = $3, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [row.id, ownerId, name],
    );
    const field = formatCustomField(updated.rows[0]);
    await tx.recordActivity({
      ...customFieldActivity(ownerId, field, "custom_field_updated"),
      beforeData: { title: row.name, collectionId: row.collection_id },
    });
    tx.emit(customFieldEvent(ownerId, field, "updated"));
  }
}
