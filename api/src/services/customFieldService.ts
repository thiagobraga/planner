import { v4 as uuidv4 } from "uuid";
import type { CreateCustomFieldRequest, CustomField, UpdateCustomFieldRequest } from "../contracts/customField.js";
import pool from "../db/pool.js";
import type { ActivityRecord } from "../types/activity.js";
import type { CustomFieldRow } from "../types/customField.js";
import type { SyncEventInput } from "../types/mutation.js";
import { AppError } from "../utils/AppError.js";
import {
  formatCustomField,
  getUsableField,
  isNameTaken,
  lockScope,
  scopeOf,
  USABLE_FIELD,
} from "./customField/access.js";
import { validateFieldName, validateIcon, validateLinkTemplate } from "./customField/validate.js";
import { UUID_RE } from "./document/schema.js";
import { runMutation } from "./mutationRunner.js";
import { requireCollectionRow } from "./task/access.js";
import { validationError } from "./task/validation.js";

export const MAX_FIELDS_PER_SCOPE = 50;

function activity(userId: string, field: CustomField, eventType: string): ActivityRecord {
  return {
    userId,
    collectionId: field.collectionId,
    entityType: "custom_field",
    entityId: field.id,
    eventType,
    afterData: { title: field.name },
  };
}

function fieldEvent(userId: string, field: CustomField, eventType: "created" | "updated" | "deleted"): SyncEventInput {
  return {
    entityType: "custom_field",
    eventType,
    entityId: field.id,
    userId,
    ...(field.collectionId && { collectionId: field.collectionId, audience: "current-collection-members" }),
    ...(eventType !== "deleted" && { payload: field }),
  };
}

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
      `INSERT INTO custom_fields (id, ${scope.column}, name, icon, link_template)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [uuidv4(), scope.id, name, icon, linkTemplate],
    );
    const field = formatCustomField(rows[0]);
    await tx.recordActivity(activity(userId, field, "custom_field_created"));
    tx.emit(fieldEvent(userId, field, "created"));
    return field;
  });
}

export async function updateCustomField(fieldId: string, userId: string, input: UpdateCustomFieldRequest): Promise<CustomField> {
  const changes = {
    ...(input.name !== undefined && { name: validateFieldName(input.name) }),
    ...(input.icon !== undefined && { icon: validateIcon(input.icon) }),
    ...(input.linkTemplate !== undefined && { link_template: validateLinkTemplate(input.linkTemplate) }),
  };
  const columns = Object.keys(changes);
  if (columns.length === 0) return formatCustomField(await getUsableField(fieldId, userId));

  return runMutation(async (tx) => {
    const before = await getUsableField(fieldId, userId, tx.client, "FOR NO KEY UPDATE OF f");
    if (changes.name !== undefined) {
      const scope = scopeOf(before);
      await lockScope(tx.client, scope);
      if (await isNameTaken(tx.client, scope, changes.name, fieldId)) throw duplicateName();
    }
    const { rows } = await tx.client.query<CustomFieldRow>(
      `UPDATE custom_fields SET ${columns.map((column, i) => `${column} = $${i + 2}`).join(", ")}, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [fieldId, ...Object.values(changes)],
    );
    const field = formatCustomField(rows[0]);
    await tx.recordActivity({ ...activity(userId, field, "custom_field_updated"), beforeData: { title: before.name } });
    tx.emit(fieldEvent(userId, field, "updated"));
    return field;
  });
}

/** Takes the field's values off every task with it. */
export async function deleteCustomField(fieldId: string, userId: string): Promise<{ success: true }> {
  await runMutation(async (tx) => {
    const field = formatCustomField(await getUsableField(fieldId, userId, tx.client, "FOR UPDATE OF f"));
    await tx.client.query("DELETE FROM custom_fields WHERE id = $1", [fieldId]);
    await tx.recordActivity(activity(userId, field, "custom_field_deleted"));
    tx.emit(fieldEvent(userId, field, "deleted"));
  });
  return { success: true };
}
