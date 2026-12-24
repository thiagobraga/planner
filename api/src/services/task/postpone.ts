import type { PoolClient } from 'pg';
import pool from '../../db/pool.js';
import { nextScheduledDate } from '../../engines/recurrenceEngine.js';
import type { RecurrenceRule } from '../../types/recurrence.js';
import type { TaskRow } from '../../types/task.js';
import { AppError } from '../../utils/AppError.js';
import { formatTimeFields } from '../../utils/taskTime.js';
import { attachLabelsAndFields } from './attach.js';
import { runMutation } from '../mutationRunner.js';
import { addDaysISO, getUserTimezone, localDateInTimezone } from '../viewService.js';
import { getAccessibleTask } from './access.js';
import { taskEvent } from './events.js';
import { formatTask } from './format.js';
import { rescheduleDescendants, taskDateKey } from './reschedule.js';

type Db = PoolClient | typeof pool;

async function nextPostponeDate(task: TaskRow, userId: string, client: Db, now: Date): Promise<string | null> {
  const currentDate = taskDateKey(task.due_date);
  if (!currentDate || !task.recurrence_rule) return null;
  const timeZone = task.due_timezone ?? await getUserTimezone(userId, client);
  const today = localDateInTimezone(now, timeZone);
  const { dueTime } = formatTimeFields(task);
  const clockTime = new Intl.DateTimeFormat('en-GB', {
    timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
  }).format(now);
  const earliest = dueTime && dueTime <= clockTime ? addDaysISO(today, 1) : today;
  return nextScheduledDate(currentDate, task.recurrence_rule as RecurrenceRule, earliest);
}

/** The date Postpone would move the task to, or null when there is none. Writes nothing. */
export async function previewPostponeDate(taskId: string, userId: string, now = new Date()): Promise<string | null> {
  const task = await getAccessibleTask(taskId, userId);
  return task.is_completed ? null : nextPostponeDate(task, userId, pool, now);
}

export function postponeRecurringTask(taskId: string, userId: string, expectedDueDate: string, now = new Date()) {
  return runMutation(async (tx) => {
    const task = await getAccessibleTask(taskId, userId, tx.client, { forUpdate: true });
    const currentDate = taskDateKey(task.due_date);
    if (currentDate !== expectedDueDate || task.is_completed) {
      throw new AppError({ code: 'TASK_SCHEDULE_CHANGED', message: 'The task schedule changed', statusCode: 409 });
    }

    const next = await nextPostponeDate(task, userId, tx.client, now);
    if (!next) {
      throw new AppError({ code: 'NO_NEXT_OCCURRENCE', message: 'There is no next occurrence', statusCode: 409 });
    }

    const { rows } = await tx.client.query<TaskRow>(
      `UPDATE tasks
       SET deadline_date = deadline_date + ($2::date - due_date), due_date = $2, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [taskId, next],
    );
    await rescheduleDescendants(tx.client, taskId, next);
    const [updated] = await attachLabelsAndFields([formatTask(rows[0])], tx.client);
    await tx.recordActivity({
      userId, collectionId: updated.collectionId, entityType: 'task', entityId: taskId, eventType: 'task_updated',
      beforeData: { dueDate: currentDate },
      afterData: { title: updated.title, fields: task.deadline_date ? ['dueDate', 'deadlineDate'] : ['dueDate'] },
    });
    tx.emit(taskEvent('updated', userId, updated));
    return updated;
  });
}
