import { v4 as uuidv4 } from "uuid";
import type { CustomFieldRow, CustomFieldScope } from "../../types/customField.js";
import type { Mutation } from "../../types/mutation.js";
import { formatCustomField, lockScope } from "./access.js";
import { customFieldEvent } from "./events.js";
import { freeName } from "./keep.js";

/** A field, the collection whose tasks get a copy of it, and the collection name to add if its own is taken there. */
type HandedField = CustomFieldRow & { heir_id: string; origin_name: string };

/** Gives each heir collection its own copy of the field, and moves the values on its tasks to the copy. */
async function copyToHeirs(tx: Mutation, actingUserId: string, handed: HandedField[]): Promise<void> {
  for (const row of handed) {
    const heir: CustomFieldScope = { column: "collection_id", id: row.heir_id };
    await lockScope(tx.client, heir);
    const name = await freeName(tx.client, heir, row.name, row.origin_name);
    const copy = await tx.client.query<CustomFieldRow>(
      "INSERT INTO custom_fields (id, collection_id, name, icon, color, link_template) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *",
      [uuidv4(), row.heir_id, name, row.icon, row.color, row.link_template],
    );
    const field = formatCustomField(copy.rows[0]);
    await tx.client.query(
      `UPDATE task_field_values v SET field_id = $1 FROM tasks t
       WHERE t.id = v.task_id AND v.field_id = $2 AND t.collection_id = $3`,
      [field.id, row.id, row.heir_id],
    );
    tx.emit(customFieldEvent(actingUserId, field, "created"));
  }
}

/**
 * For an owner deleting their account, who cannot inherit: fields of these
 * collections go to the collections whose tasks still use them. Call it once
 * the collections' own tasks are deleted.
 */
export async function handOverFieldsUsedElsewhere(tx: Mutation, collectionIds: string[], leavingUserId: string): Promise<void> {
  const { rows } = await tx.client.query<HandedField>(
    `SELECT DISTINCT f.*, c.name AS origin_name, t.collection_id AS heir_id
     FROM custom_fields f
     INNER JOIN collections c ON c.id = f.collection_id
     INNER JOIN task_field_values v ON v.field_id = f.id
     INNER JOIN tasks t ON t.id = v.task_id
     WHERE f.collection_id = ANY($1::uuid[]) AND t.collection_id <> ALL($1::uuid[]) AND t.user_id <> $2
     ORDER BY heir_id, f.name, f.id`,
    [collectionIds, leavingUserId],
  );
  await copyToHeirs(tx, leavingUserId, rows);
}

/**
 * When someone leaves a collection, neither side may keep changing what the
 * other sees: their personal fields on its tasks become the collection's, and
 * its fields on tasks they moved to collections of their own become theirs.
 */
export async function separateFields(tx: Mutation, collectionId: string, leavingUserId: string, actingUserId: string): Promise<void> {
  const { rows } = await tx.client.query<HandedField>(
    `SELECT DISTINCT f.*, origin.name AS origin_name, t.collection_id AS heir_id
     FROM custom_fields f
     INNER JOIN task_field_values v ON v.field_id = f.id
     INNER JOIN tasks t ON t.id = v.task_id
     INNER JOIN collections heir ON heir.id = t.collection_id
     INNER JOIN collections origin ON origin.id = $1
     WHERE (f.user_id = $2 AND heir.id = $1) OR (f.collection_id = $1 AND heir.user_id = $2)
     ORDER BY heir_id, f.name, f.id`,
    [collectionId, leavingUserId],
  );
  await copyToHeirs(tx, actingUserId, rows);
}
