import { v4 as uuidv4 } from "uuid";
import pool from "../../db/pool.js";
import type { StatusRow, Status } from "../../types/status.js";
import { formatStatus, publishStatusEvent, verifyCollectionAccess } from "./common.js";

interface DefaultStatusName {
  name: string;
  isCompletionStatus?: boolean;
}

export const DEFAULT_STATUS_NAMES: Record<string, DefaultStatusName[]> = {
  en: [
    { name: "Backlog" },
    { name: "Todo" },
    { name: "Doing" },
    { name: "Completed", isCompletionStatus: true },
  ],
  "pt-BR": [
    { name: "Backlog" },
    { name: "A fazer" },
    { name: "Fazendo" },
    { name: "Concluído", isCompletionStatus: true },
  ],
};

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

    const statuses = existing.rows as StatusRow[];
    const created: StatusRow[] = [];

    if (statuses.length === 0) {
      const localeResult = await client.query(`SELECT locale FROM preferences WHERE user_id = $1`, [userId]);
      const locale = (localeResult.rows[0]?.locale as string | undefined) ?? "en";
      const defaults = DEFAULT_STATUS_NAMES[locale] ?? DEFAULT_STATUS_NAMES.en;

      for (let i = 0; i < defaults.length; i++) {
        const result = await client.query(
          `INSERT INTO task_statuses (id, collection_id, name, order_value)
           VALUES ($1, $2, $3, $4)
           RETURNING *`,
          [uuidv4(), collectionId, defaults[i].name, i * 1000],
        );
        const row = result.rows[0] as StatusRow;
        created.push(row);
        statuses.push(row);
        if (defaults[i].isCompletionStatus) completionStatusId = row.id;
      }
    }

    if (!completionStatusId && statuses.length > 0) {
      throw new Error(`Collection ${collectionId} has statuses but no completion status`);
    }
    if (completionStatusId && collectionResult.rows[0]?.completion_status_id !== completionStatusId) {
      await client.query(
        `UPDATE collections SET completion_status_id = $1, updated_at = NOW() WHERE id = $2`,
        [completionStatusId, collectionId],
      );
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
    if (created.length > 0) {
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
