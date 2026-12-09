import type { PoolClient } from 'pg';

export function taskDateKey(value: string | Date | null | undefined): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}

export function rescheduleDescendants(client: PoolClient, taskId: string, dueDate: string | null) {
  return client.query(
    `WITH RECURSIVE descendants AS (
       SELECT id FROM tasks WHERE parent_task_id = $1
       UNION ALL
       SELECT t.id FROM tasks t
       INNER JOIN descendants d ON t.parent_task_id = d.id
     )
     UPDATE tasks SET due_date = $2, updated_at = NOW()
     WHERE id IN (SELECT id FROM descendants)`,
    [taskId, dueDate],
  );
}
