import type { CustomField } from "../../contracts/customField.js";
import type { ActivityRecord } from "../../types/activity.js";
import type { SyncEventInput } from "../../types/mutation.js";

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
