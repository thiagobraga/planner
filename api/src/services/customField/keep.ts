import type { PoolClient } from "pg";
import { v4 as uuidv4 } from "uuid";
import type { CustomFieldRow, CustomFieldScope } from "../../types/customField.js";
import type { Mutation } from "../../types/mutation.js";
import { formatCustomField, isNameTaken, lockScope } from "./access.js";
import { customFieldActivity, customFieldEvent, emitFieldChange } from "./events.js";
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

async function collectionTree(client: PoolClient, rootIds: string[]): Promise<string[]> {
  const { rows } = await client.query<{ id: string }>(
    `WITH RECURSIVE tree AS (
       SELECT id FROM collections WHERE id = ANY($1::uuid[])
       UNION
       SELECT c.id FROM collections c INNER JOIN tree ON c.parent_id = tree.id
     )
     SELECT id FROM tree`,
    [rootIds],
  );
  return rows.map((row) => row.id);
}

/**
 * These collections and everything nested in them, held so that none can be
 * moved out before they are deleted, along with their fields, so that nobody
 * can set a value (`lockFieldsToSet`) meanwhile. The locks are weaker than FOR
 * UPDATE so that adding a task or completing a repeating one, which hold a task
 * first, cannot deadlock with the delete.
 */
export async function lockCollectionTree(client: PoolClient, rootIds: string[]): Promise<string[]> {
  let locked: string[] = [];
  let tree = await collectionTree(client, rootIds);
  while (tree.length !== locked.length || tree.some((id) => !locked.includes(id))) {
    await client.query("SELECT id FROM collections WHERE id = ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE", [tree]);
    locked = tree;
    tree = await collectionTree(client, rootIds);
  }
  await client.query(
    "SELECT id FROM custom_fields WHERE collection_id = ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE",
    [locked],
  );
  return locked;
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
    await emitFieldChange(tx, ownerId, field, "updated");
  }
}

/**
 * For an owner who is leaving, so cannot inherit: each collection whose tasks
 * still use a field of these collections gets its own copy, and the values move
 * to it. Call it once the collections' own tasks are deleted.
 */
export async function handOverFieldsUsedElsewhere(tx: Mutation, collectionIds: string[], leavingUserId: string): Promise<void> {
  const { rows } = await tx.client.query<CustomFieldRow & { collection_name: string; heir_id: string }>(
    `SELECT DISTINCT f.*, c.name AS collection_name, t.collection_id AS heir_id
     FROM custom_fields f
     INNER JOIN collections c ON c.id = f.collection_id
     INNER JOIN task_field_values v ON v.field_id = f.id
     INNER JOIN tasks t ON t.id = v.task_id
     WHERE f.collection_id = ANY($1::uuid[]) AND t.collection_id <> ALL($1::uuid[]) AND t.user_id <> $2
     ORDER BY heir_id, f.name, f.id`,
    [collectionIds, leavingUserId],
  );
  for (const row of rows) {
    const heir: CustomFieldScope = { column: "collection_id", id: row.heir_id };
    await lockScope(tx.client, heir);
    const name = await freeName(tx.client, heir, row.name, row.collection_name);
    const copy = await tx.client.query<CustomFieldRow>(
      `INSERT INTO custom_fields (id, collection_id, name, icon, link_template) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [uuidv4(), row.heir_id, name, row.icon, row.link_template],
    );
    const field = formatCustomField(copy.rows[0]);
    await tx.client.query(
      `UPDATE task_field_values v SET field_id = $1 FROM tasks t
       WHERE t.id = v.task_id AND v.field_id = $2 AND t.collection_id = $3`,
      [field.id, row.id, row.heir_id],
    );
    tx.emit(customFieldEvent(leavingUserId, field, "created"));
  }
}
