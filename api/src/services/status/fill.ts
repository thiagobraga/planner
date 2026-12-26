import pool from "../../db/pool.js";
import { createDefaultStatuses } from "./defaults.js";
import { initialStatusSql } from "./initial.js";

interface MissingStatuses {
  collections: number;
  tasks: number;
}

const NO_STATUSES = "NOT EXISTS (SELECT 1 FROM task_statuses s WHERE s.collection_id = c.id)";

async function countMissing(collectionId: string | null): Promise<MissingStatuses> {
  const { rows } = await pool.query<MissingStatuses>(
    `SELECT
       (SELECT COUNT(*)::int FROM collections c WHERE ${NO_STATUSES} AND ($1::uuid IS NULL OR c.id = $1)) AS collections,
       (SELECT COUNT(*)::int FROM tasks t
        WHERE t.status_id IS NULL AND t.collection_id IS NOT NULL AND ($1::uuid IS NULL OR t.collection_id = $1)) AS tasks`,
    [collectionId],
  );
  return rows[0];
}

async function fillCollection(collectionId: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ user_id: string; is_empty: boolean }>(
      `SELECT c.user_id, ${NO_STATUSES} AS is_empty FROM collections c WHERE c.id = $1 FOR UPDATE`,
      [collectionId],
    );
    // The collection can be deleted while the script runs.
    if (rows.length > 0) {
      if (rows[0].is_empty) await createDefaultStatuses(client, collectionId, rows[0].user_id);
      await client.query(
        `UPDATE tasks SET status_id = ${initialStatusSql("$1", "is_completed")}
         WHERE collection_id = $1 AND status_id IS NULL`,
        [collectionId],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Gives statuses to collections and tasks that have none, and returns what is still missing. */
export async function fillStatuses(options: { apply: boolean; collectionId?: string }): Promise<MissingStatuses> {
  const only = options.collectionId ?? null;
  if (options.apply) {
    const { rows } = await pool.query<{ id: string }>(
      `SELECT c.id FROM collections c
       WHERE ($1::uuid IS NULL OR c.id = $1)
         AND (${NO_STATUSES} OR EXISTS (SELECT 1 FROM tasks t WHERE t.collection_id = c.id AND t.status_id IS NULL))
       ORDER BY c.id`,
      [only],
    );
    for (const { id } of rows) await fillCollection(id);
  }
  return countMissing(only);
}
