import type { PoolClient } from "pg";

/**
 * SQL for the status of a task that comes with none: the completion status if it is completed,
 * otherwise the first open one. Pass a parameter or a column, never a value.
 */
export function initialStatusSql(collectionId: string, isCompleted = "false"): string {
  return `(SELECT CASE WHEN ${isCompleted} THEN c.completion_status_id ELSE (
    SELECT s.id FROM task_statuses s
    WHERE s.collection_id = c.id AND s.id IS DISTINCT FROM c.completion_status_id
    ORDER BY s.order_value, s.created_at, s.id LIMIT 1
  ) END FROM collections c WHERE c.id = ${collectionId}::uuid)`;
}

export async function initialStatusId(client: PoolClient, collectionId: string, isCompleted: boolean): Promise<string | null> {
  const { rows } = await client.query<{ id: string | null }>(
    `SELECT ${initialStatusSql("$1", "$2::boolean")} AS id`,
    [collectionId, isCompleted],
  );
  return rows[0].id;
}
