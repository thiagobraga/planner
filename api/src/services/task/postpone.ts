import { nextScheduledDate } from '../../engines/recurrenceEngine.js';
import type { RecurrenceRule } from '../../types/recurrence.js';
import type { TaskRow } from '../../types/task.js';
import { AppError } from '../../utils/AppError.js';
import { formatTimeFields } from '../../utils/taskTime.js';
import { attachLabels } from '../labelService.js';
import { runMutation } from '../mutationRunner.js';
import { addDaysISO, getUserTimezone, localDateInTimezone } from '../viewService.js';
import { getAccessibleTask } from './access.js';
import { taskEvent } from './events.js';
import { formatTask } from './format.js';
import { rescheduleDescendants, taskDateKey } from './reschedule.js';

export function postponeRecurringTask(taskId: string, userId: string, expectedDueDate: string, now = new Date()) {
  return runMutation(async (tx) => {
    const task = await getAccessibleTask(taskId, userId, tx.client, { forUpdate: true });
    const currentDate = taskDateKey(task.due_date);
    if (currentDate !== expectedDueDate || task.is_completed) {
      throw new AppError({ code: 'TASK_SCHEDULE_CHANGED', message: 'The task schedule changed', statusCode: 409 });
    }

    const timeZone = task.due_timezone ?? await getUserTimezone(userId, tx.client);
    const today = localDateInTimezone(now, timeZone);
    const { dueTime } = formatTimeFields(task);
    const clockTime = new Intl.DateTimeFormat('en-GB', {
      timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
    }).format(now);
    const earliest = dueTime && dueTime <= clockTime ? addDaysISO(today, 1) : today;
    const next = task.recurrence_rule && nextScheduledDate(currentDate, task.recurrence_rule as RecurrenceRule, earliest);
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
    const [updated] = await attachLabels([formatTask(rows[0])], tx.client);
    await tx.recordActivity({
      userId, collectionId: updated.collectionId, entityType: 'task', entityId: taskId, eventType: 'task_updated',
      beforeData: { dueDate: currentDate },
      afterData: { title: updated.title, fields: task.deadline_date ? ['dueDate', 'deadlineDate'] : ['dueDate'] },
    });
    tx.emit(taskEvent('updated', userId, updated));
    return updated;
  });
}
