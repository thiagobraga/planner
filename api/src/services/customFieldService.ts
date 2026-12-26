import { v4 as uuidv4 } from "uuid";
import type { CreateCustomFieldRequest, CustomField, UpdateCustomFieldRequest } from "../contracts/customField.js";
import pool from "../db/pool.js";
import type { CustomFieldRow } from "../types/customField.js";
import { AppError } from "../utils/AppError.js";
import {
  formatCustomField,
  getUsableField,
  isNameTaken,
  lockScope,
  scopeOf,
  USABLE_FIELD,
} from "./customField/access.js";
import { customFieldActivity, customFieldEvent, emitFieldChange } from "./customField/events.js";
import { validateFieldColor, validateFieldName, validateIcon, validateLinkTemplate } from "./customField/validate.js";
import { UUID_RE } from "./document/schema.js";
import { runMutation } from "./mutationRunner.js";
import { requireCollectionRow } from "./task/access.js";
import { validationError } from "./task/validation.js";

export const MAX_FIELDS_PER_SCOPE = 50;

function duplicateName(): AppError {
  return new AppError({ code: "CONFLICT", message: "A custom field with this name already exists", statusCode: 409 });
}

async function requireCollection(collectionId: string, userId: string): Promise<void> {
  if (!UUID_RE.test(collectionId)) {
    throw new AppError({ code: "NOT_FOUND", message: "Collection not found", statusCode: 404 });
  }
  await requireCollectionRow(collectionId, userId);
}

/**
 * Everything the user can use, or what one collection offers them: its fields
 * and their own, minus the personal ones it has a namesake for.
 */
export async function listCustomFields(userId: string, collectionId?: string): Promise<CustomField[]> {
  if (collectionId !== undefined) await requireCollection(collectionId, userId);
  const { rows } = await pool.query<CustomFieldRow>(
    `SELECT f.* FROM custom_fields f
     WHERE ${USABLE_FIELD}
       AND ($2::uuid IS NULL OR f.collection_id = $2 OR (f.user_id IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM custom_fields shared
         WHERE shared.collection_id = $2 AND LOWER(shared.name) = LOWER(f.name))))
     ORDER BY LOWER(f.name), f.id`,
    [userId, collectionId ?? null],
  );
  return rows.map(formatCustomField);
}

export async function countFieldValues(fieldId: string, userId: string): Promise<number> {
  await getUsableField(fieldId, userId);
  const { rows } = await pool.query<{ count: number }>(
    "SELECT COUNT(*)::int AS count FROM task_field_values WHERE field_id = $1",
    [fieldId],
  );
  return rows[0].count;
}

export async function createCustomField(userId: string, input: CreateCustomFieldRequest): Promise<CustomField> {
  const name = validateFieldName(input.name);
  const icon = validateIcon(input.icon ?? "link");
  const color = validateFieldColor(input.color);
  const linkTemplate = validateLinkTemplate(input.linkTemplate);
  const collectionId = input.collectionId ?? null;
  if (collectionId !== null) await requireCollection(collectionId, userId);
  const scope = scopeOf({ user_id: collectionId === null ? userId : null, collection_id: collectionId });

  return runMutation(async (tx) => {
    await lockScope(tx.client, scope);
    if (await isNameTaken(tx.client, scope, name)) throw duplicateName();
    const { rows: [{ count }] } = await tx.client.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM custom_fields WHERE ${scope.column} = $1`,
      [scope.id],
    );
    if (count >= MAX_FIELDS_PER_SCOPE) {
      throw validationError("name", `No more than ${MAX_FIELDS_PER_SCOPE} custom fields fit here. Delete one first.`);
    }

    const { rows } = await tx.client.query<CustomFieldRow>(
      `INSERT INTO custom_fields (id, ${scope.column}, name, icon, color, link_template)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [uuidv4(), scope.id, name, icon, color, linkTemplate],
    );
    const field = formatCustomField(rows[0]);
    await tx.recordActivity(customFieldActivity(userId, field, "custom_field_created"));
    tx.emit(customFieldEvent(userId, field, "created"));
    return field;
  });
}

export async function updateCustomField(fieldId: string, userId: string, input: UpdateCustomFieldRequest): Promise<CustomField> {
  const changes = {
    ...(input.name !== undefined && { name: validateFieldName(input.name) }),
    ...(input.icon !== undefined && { icon: validateIcon(input.icon) }),
    ...(input.color !== undefined && { color: validateFieldColor(input.color) }),
    ...(input.linkTemplate !== undefined && { link_template: validateLinkTemplate(input.linkTemplate) }),
  };
  const columns = Object.keys(changes);
  if (columns.length === 0) return formatCustomField(await getUsableField(fieldId, userId));

  return runMutation(async (tx) => {
    if (changes.name !== undefined) {
      // Before the field, in the order deleting a collection locks them.
      const scope = scopeOf(await getUsableField(fieldId, userId, tx.client));
      await lockScope(tx.client, scope);
      if (await isNameTaken(tx.client, scope, changes.name, fieldId)) throw duplicateName();
    }
    const before = await getUsableField(fieldId, userId, tx.client, "FOR NO KEY UPDATE OF f");
    const { rows } = await tx.client.query<CustomFieldRow>(
      `UPDATE custom_fields SET ${columns.map((column, i) => `${column} = $${i + 2}`).join(", ")}, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [fieldId, ...Object.values(changes)],
    );
    const field = formatCustomField(rows[0]);
    await tx.recordActivity({ ...customFieldActivity(userId, field, "custom_field_updated"), beforeData: { title: before.name } });
    await emitFieldChange(tx, userId, field, "updated");
    return field;
  });
}

/** Takes the field's values off every task with it. */
export async function deleteCustomField(fieldId: string, userId: string): Promise<{ success: true }> {
  await runMutation(async (tx) => {
    const field = formatCustomField(await getUsableField(fieldId, userId, tx.client, "FOR UPDATE OF f"));
    await emitFieldChange(tx, userId, field, "deleted");
    await tx.client.query("DELETE FROM custom_fields WHERE id = $1", [fieldId]);
    await tx.recordActivity(customFieldActivity(userId, field, "custom_field_deleted"));
  });
  return { success: true };
}
