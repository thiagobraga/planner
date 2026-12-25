import type { TaskDetailDto, TaskDetailItem, TaskDetailRecurrence, TaskDetailTask } from '../../contracts/taskDetail.js';
import {
  findTaskAncestors,
  findTaskDescendants,
  findTaskDetailMeta,
} from '../../repositories/taskDetailRepository.js';
import type { TaskRow } from '../../types/task.js';
import { formatTimeFields } from '../../utils/taskTime.js';
import { attachLabelsAndFields } from './attach.js';
import { getAccessibleTask } from './access.js';
import { readTaskClaim } from './claim.js';
import type { DetailItemRow } from '../../types/task.js';

function formatDetailItem(row: DetailItemRow): TaskDetailItem {
  return {
    id: row.id,
    parentTaskId: row.parent_task_id,
    collectionId: row.collection_id,
    sectionId: row.section_id,
    title: row.title,
    type: row.type as TaskDetailItem['type'],
    isCompleted: row.is_completed,
    statusId: row.status_id,
    priority: row.priority,
    dueDate: row.due_date,
    deadlineDate: row.deadline_date instanceof Date ? row.deadline_date.toISOString() : row.deadline_date,
    orderValue: row.order_value,
    depth: row.depth,
  };
}

async function formatDetailTask(row: TaskRow): Promise<TaskDetailTask> {
  const [{ labels, fields }] = await attachLabelsAndFields([{ id: row.id }]);
  const { dueTime, endTime, durationMinutes, deadlineTime } = formatTimeFields(row);
  return {
    ...formatDetailItem(row),
    dueTime,
    endTime,
    durationMinutes,
    deadlineTime,
    recurrenceRule: row.recurrence_rule as TaskDetailRecurrence | null,
    labels: labels.map(({ id, name, color }) => ({ id, name, color })),
    fields,
  };
}

/**
 * One entry for the detail panel: the task, its parent chain for the
 * breadcrumb and its whole subtree, completed items included so progress
 * counts are exact whatever the list's hide-completed preference says.
 */
export async function getTaskDetail(taskId: string, userId: string): Promise<TaskDetailDto> {
  const row = await getAccessibleTask(taskId, userId);
  const [task, ancestors, descendants, claim, meta] = await Promise.all([
    formatDetailTask(row),
    row.parent_task_id ? findTaskAncestors(row.id, row.parent_task_id, row.collection_id) : Promise.resolve([]),
    findTaskDescendants(row.id, row.collection_id),
    readTaskClaim(row.id),
    findTaskDetailMeta(row.collection_id, row.status_id, row.section_id),
  ]);
  return {
    task,
    collection: { id: row.collection_id, name: meta?.collection_name ?? '', color: meta?.collection_color ?? '' },
    section: row.section_id && meta?.section_name ? { id: row.section_id, name: meta.section_name } : null,
    status: row.status_id && meta?.status_name && meta?.status_color
      ? { id: row.status_id, name: meta.status_name, color: meta.status_color }
      : null,
    ancestors,
    descendants: descendants.map(formatDetailItem),
    claim: claim && { label: claim.label, actorType: claim.actorType, claimedAt: claim.claimedAt, expiresAt: claim.expiresAt },
  };
}
