import type { CustomField } from "../../contracts/customField.js";
import type { ActivityRecord } from "../../types/activity.js";
import type { Mutation, SyncEventInput } from "../../types/mutation.js";

export function customFieldActivity(userId: string, field: CustomField, eventType: string): ActivityRecord {
  return {
    userId,
    collectionId: field.collectionId,
    entityType: "custom_field",
    entityId: field.id,
    eventType,
    afterData: { title: field.name },
  };
}

export function customFieldEvent(
  userId: string,
  field: CustomField,
  eventType: "created" | "updated" | "deleted",
): SyncEventInput {
  return {
    entityType: "custom_field",
    eventType,
    entityId: field.id,
    userId,
    ...(field.collectionId && { collectionId: field.collectionId, audience: "current-collection-members" }),
    ...(eventType !== "deleted" && { payload: field }),
  };
}

/**
 * Tells the field's own scope, and the members of every other collection whose
 * tasks show it, who get no payload because they may not see its settings.
 * Call it before deleting the field: its values say who those are.
 */
export async function emitFieldChange(
  tx: Mutation,
  userId: string,
  field: CustomField,
  eventType: "updated" | "deleted",
): Promise<void> {
  tx.emit(customFieldEvent(userId, field, eventType));
  const { rows } = await tx.client.query<{ collection_id: string }>(
    `SELECT DISTINCT t.collection_id
     FROM task_field_values v
     INNER JOIN tasks t ON t.id = v.task_id
     INNER JOIN collections c ON c.id = t.collection_id
     WHERE v.field_id = $1 AND t.collection_id IS DISTINCT FROM $2::uuid
       AND (c.user_id <> $3 OR EXISTS (SELECT 1 FROM collaborators WHERE collection_id = c.id))`,
    [field.id, field.collectionId, userId],
  );
  for (const { collection_id } of rows) {
    tx.emit({
      entityType: "custom_field",
      eventType,
      entityId: field.id,
      userId,
      collectionId: collection_id,
      audience: "current-collection-members",
    });
  }
}
