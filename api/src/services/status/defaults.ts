import type { PoolClient } from "pg";
import { v4 as uuidv4 } from "uuid";
import pool from "../../db/pool.js";
import type { StatusRow, Status } from "../../types/status.js";
import { formatStatus, publishStatusEvent, verifyCollectionAccess } from "./common.js";

const DEFAULT_STATUS_NAMES: Record<string, { open: string[]; completion: string }> = {
  en: { open: ["Backlog", "Todo", "Doing"], completion: "Completed" },
  "pt-BR": { open: ["Backlog", "A fazer", "Fazendo"], completion: "Concluído" },
};

/** Creates the statuses of a collection that has none, in the language of `userId`, and returns the completion status. */
export async function createDefaultStatuses(client: PoolClient, collectionId: string, userId: string): Promise<string> {
  const { rows } = await client.query<{ locale: string }>(`SELECT locale FROM preferences WHERE user_id = $1`, [userId]);
  const { open, completion } = DEFAULT_STATUS_NAMES[rows[0]?.locale] ?? DEFAULT_STATUS_NAMES.en;
  const completionStatusId = uuidv4();

  await client.query(
    `INSERT INTO task_statuses (id, collection_id, name, order_value)
     SELECT status.id, $1, status.name, (status.position - 1) * 1000
     FROM unnest($2::uuid[], $3::text[]) WITH ORDINALITY AS status(id, name, position)`,
    [collectionId, [...open.map(() => uuidv4()), completionStatusId], [...open, completion]],
  );
  await client.query(
    `UPDATE collections SET completion_status_id = $1, updated_at = NOW() WHERE id = $2`,
    [completionStatusId, collectionId],
  );
  return completionStatusId;
}

// Idempotent: two tabs opening the board at once must not double-seed.
export async function ensureCollectionStatuses(collectionId: string, userId: string): Promise<Status[]> {
  await verifyCollectionAccess(collectionId, userId);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const collectionResult = await client.query(
      `SELECT id, completion_status_id FROM collections WHERE id = $1 FOR UPDATE`,
      [collectionId],
    );
    let completionStatusId = collectionResult.rows[0]?.completion_status_id as string | null | undefined;

    const existing = await client.query(
      `SELECT * FROM task_statuses WHERE collection_id = $1 ORDER BY order_value ASC`,
      [collectionId],
    );

    let statuses = existing.rows as StatusRow[];
    const isNew = statuses.length === 0;
    if (isNew) {
      completionStatusId = await createDefaultStatuses(client, collectionId, userId);
      const created = await client.query(
        `SELECT * FROM task_statuses WHERE collection_id = $1 ORDER BY order_value ASC`,
        [collectionId],
      );
      statuses = created.rows as StatusRow[];
    }

    if (!completionStatusId && statuses.length > 0) {
      throw new Error(`Collection ${collectionId} has statuses but no completion status`);
    }

    const completionStatus = statuses.find((status) => status.id === completionStatusId);
    const firstOpenColumn = statuses.find((status) => status.id !== completionStatusId);

    // File status-less tasks explicitly - one state, one representation, rather
    // than treating NULL as "first column" at render time.
    let completedTaskCount = 0;
    if (completionStatus) {
      const completedTasks = await client.query(
        `UPDATE tasks SET status_id = $1, updated_at = NOW()
         WHERE collection_id = $2 AND status_id IS NULL AND is_completed = true
         RETURNING id`,
        [completionStatus.id, collectionId],
      );
      completedTaskCount = completedTasks.rowCount ?? completedTasks.rows.length;
    }

    let openTaskCount = 0;
    if (firstOpenColumn) {
      const openTasks = await client.query(
        `UPDATE tasks SET status_id = $1, updated_at = NOW()
         WHERE collection_id = $2 AND status_id IS NULL AND is_completed = false
         RETURNING id`,
        [firstOpenColumn.id, collectionId],
      );
      openTaskCount = openTasks.rowCount ?? openTasks.rows.length;
    }

    await client.query("COMMIT");

    const formatted = statuses.map((row) => formatStatus(row));
    if (isNew) {
      for (const status of formatted) {
        publishStatusEvent("created", status.id, userId, collectionId, status);
      }
    } else {
      if (completedTaskCount > 0 && completionStatus) {
        publishStatusEvent("updated", completionStatus.id, userId, collectionId, formatStatus(completionStatus));
      }
      if (openTaskCount > 0 && firstOpenColumn) {
        publishStatusEvent("updated", firstOpenColumn.id, userId, collectionId, formatStatus(firstOpenColumn));
      }
    }

    return formatted;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
