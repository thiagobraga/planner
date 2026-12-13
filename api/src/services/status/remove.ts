import pool from "../../db/pool.js";
import { AppError } from "../../utils/AppError.js";
import { syncCompletionToStatus } from "../completionSync.js";
import { recordActivity } from "../activityService.js";
import type { StatusRow, DeleteStatusOptions } from "../../types/status.js";
import { formatStatus, publishStatusEvent, activity, invalidReassignment, verifyStatusAccess } from "./common.js";

export async function deleteStatus(statusId: string, userId: string, options: DeleteStatusOptions = {}): Promise<{ success: true }> {
  const status = await verifyStatusAccess(statusId, userId);

  const client = await pool.connect();
  let cleanedRoutes: StatusRow[];
  try {
    await client.query("BEGIN");

    const collectionLock = await client.query(
      `SELECT id, completion_status_id FROM collections
       WHERE id = $1
         AND (user_id = $2 OR id IN (SELECT collection_id FROM collaborators WHERE user_id = $2))
       FOR UPDATE`,
      [status.collection_id, userId],
    );
    if (collectionLock.rows.length === 0) {
      throw new AppError({
        code: "NOT_FOUND",
        message: "Collection not found or not accessible",
        statusCode: 404,
      });
    }

    const lockedResult = await client.query(
      `SELECT * FROM task_statuses WHERE collection_id = $1 ORDER BY id FOR UPDATE`,
      [status.collection_id],
    );
    const lockedStatuses = lockedResult.rows as StatusRow[];
    if (!lockedStatuses.some((candidate) => candidate.id === statusId)) {
      throw new AppError({
        code: "NOT_FOUND",
        message: "Status not found or not accessible",
        statusCode: 404,
      });
    }
    if (lockedStatuses.length <= 1) {
      throw new AppError({
        code: "CONFLICT",
        message: "Cannot delete the last status in a collection",
        statusCode: 409,
      });
    }

    const reassignToStatusId = options.reassignToStatusId;
    const targetStatus = lockedStatuses.find((candidate) => candidate.id === reassignToStatusId);
    if (reassignToStatusId === statusId) {
      throw invalidReassignment("Reassignment status must be different from the deleted status");
    }
    if (reassignToStatusId !== undefined && !targetStatus) {
      throw invalidReassignment("Reassignment status must belong to the same collection");
    }

    const completionStatusId = collectionLock.rows[0].completion_status_id as string | null;
    if (completionStatusId === statusId && !targetStatus) {
      throw invalidReassignment("Deleting the completion status requires a reassignment status");
    }
    if (completionStatusId === statusId && targetStatus) {
      await client.query(
        `UPDATE collections SET completion_status_id = $1, updated_at = NOW() WHERE id = $2`,
        [targetStatus.id, status.collection_id],
      );
    }

    const reassignedTasks = await client.query(
      `UPDATE tasks SET status_id = $1, updated_at = NOW() WHERE status_id = $2
       RETURNING id, status_id`,
      [reassignToStatusId ?? null, statusId],
    );
    await client.query(
      `UPDATE tasks SET previous_status_id = $1 WHERE previous_status_id = $2`,
      [reassignToStatusId ?? null, statusId],
    );

    if (reassignToStatusId) {
      for (const task of reassignedTasks.rows as { id: string; status_id: string }[]) {
        await syncCompletionToStatus(client, {
          taskId: task.id,
          userId,
          statusId: task.status_id,
          collectionId: status.collection_id,
        });
      }
    }

    const cleaned = await client.query(
      `UPDATE task_statuses
       SET next_status_id = NULLIF(next_status_id, $1),
           accept_status_id = NULLIF(accept_status_id, $1),
           reject_status_id = NULLIF(reject_status_id, $1),
           next_status_mode = CASE WHEN next_status_id = $1 THEN 'disabled' ELSE next_status_mode END,
           updated_at = NOW()
       WHERE collection_id = $2 AND id != $1
         AND (next_status_id = $1 OR accept_status_id = $1 OR reject_status_id = $1)
       RETURNING *`,
      [statusId, status.collection_id],
    );
    cleanedRoutes = (cleaned?.rows ?? []) as StatusRow[];

    await client.query(`DELETE FROM task_statuses WHERE id = $1`, [statusId]);

    await recordActivity(client, activity(userId, status.collection_id, "status_deleted", statusId, status.name, {
      reassignedTasks: reassignedTasks.rows.length,
    }));
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  publishStatusEvent("deleted", statusId, userId, status.collection_id);
  for (const cleaned of cleanedRoutes) {
    publishStatusEvent("updated", cleaned.id, userId, status.collection_id, formatStatus(cleaned));
  }
  return { success: true };
}
