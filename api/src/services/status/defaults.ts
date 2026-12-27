import type { PoolClient } from "pg";
import { v4 as uuidv4 } from "uuid";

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
