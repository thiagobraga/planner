import pool from "../../db/pool.js";
import { AppError } from "../../utils/AppError.js";
import { buildEvent, publishEvent } from "../syncService.js";
import type { StatusRow, Status } from "../../types/status.js";

export function formatStatus(row: StatusRow): Status {
  return {
    id: row.id,
    collectionId: row.collection_id,
    name: row.name,
    color: row.color,
    orderValue: row.order_value,
    nextStatusMode: row.next_status_mode ?? "default",
    nextStatusId: row.next_status_id ?? null,
    acceptStatusId: row.accept_status_id ?? null,
    rejectStatusId: row.reject_status_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function publishStatusEvent(
  eventType: "created" | "updated" | "deleted",
  entityId: string,
  userId: string,
  collectionId: string,
  payload?: unknown,
) {
  publishEvent(
    buildEvent({
      entityType: "status",
      eventType,
      entityId,
      userId,
      collectionId,
      payload,
    }),
  ).catch((err) => console.error("[sync] publish failed", err));
}

export function activity(userId: string, collectionId: string, eventType: string, entityId: string, title: string, details: object = {}) {
  return { userId, collectionId, entityType: "status", entityId, eventType, afterData: { title, ...details } };
}

export function invalidReassignment(message: string): AppError {
  return new AppError({
    code: "VALIDATION_ERROR",
    message: "Validation failed",
    statusCode: 400,
    details: [{ field: "reassignToStatusId", message }],
  });
}

export async function verifyCollectionAccess(collectionId: string, userId: string): Promise<void> {
  const result = await pool.query(
    `SELECT id FROM collections
     WHERE id = $1
       AND (user_id = $2 OR id IN (SELECT collection_id FROM collaborators WHERE user_id = $2))`,
    [collectionId, userId],
  );

  if (result.rows.length === 0) {
    throw new AppError({
      code: "NOT_FOUND",
      message: "Collection not found or not accessible",
      statusCode: 404,
    });
  }
}

export async function verifyStatusAccess(statusId: string, userId: string): Promise<StatusRow> {
  const result = await pool.query(
    `SELECT s.* FROM task_statuses s
     INNER JOIN collections p ON s.collection_id = p.id
     WHERE s.id = $1
       AND (p.user_id = $2 OR p.id IN (SELECT collection_id FROM collaborators WHERE user_id = $2))`,
    [statusId, userId],
  );

  if (result.rows.length === 0) {
    throw new AppError({
      code: "NOT_FOUND",
      message: "Status not found or not accessible",
      statusCode: 404,
    });
  }

  return result.rows[0] as StatusRow;
}
