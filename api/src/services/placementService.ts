import pool from "../db/pool.js";
import type { TaskPlacement } from "../types/mcp.js";

/** Section and status names for tasks the caller has already been allowed to read. */
export async function getTaskPlacements(taskIds: string[]): Promise<Map<string, TaskPlacement>> {
  if (taskIds.length === 0) return new Map();
  const result = await pool.query(
    `SELECT t.id, sec.name AS section_name, st.name AS status_name
     FROM tasks t
     LEFT JOIN sections sec ON sec.id = t.section_id
     LEFT JOIN task_statuses st ON st.id = t.status_id
     WHERE t.id = ANY($1::uuid[])`,
    [taskIds],
  );
  return new Map(
    (result.rows as { id: string; section_name: string | null; status_name: string | null }[]).map((row) => [
      row.id,
      { sectionName: row.section_name, statusName: row.status_name },
    ]),
  );
}
