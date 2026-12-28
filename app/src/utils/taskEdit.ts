import type { TaskDetailDto } from '../contracts/taskDetail';
import type { LabelSummary } from '../types/api';
import type { Task } from '../types/task';
import type { EditableTask, TaskEdit } from '../types/taskEdit';
import { movedToCollection } from './dailySections';
import { applySchedule, scheduleEnd } from './taskTime';

export function withLabel<T extends LabelSummary>(labels: T[], label: T, on: boolean): T[] {
  if (labels.some(({ id }) => id === label.id) === on) return labels;
  return on
    ? [...labels, label].sort((a, b) => a.name.localeCompare(b.name))
    : labels.filter(({ id }) => id !== label.id);
}

export function isCurrentValue(task: EditableTask, edit: TaskEdit): boolean {
  switch (edit.kind) {
    case 'priority': return task.priority === edit.priority;
    case 'type': return task.type === edit.type;
    case 'collection': return task.collectionId === edit.collection.id;
    case 'status': return task.statusId === edit.status.id && task.isCompleted === edit.completes;
    case 'schedule':
    case 'label': return false;
  }
}

export function editRow(row: Task, edit: TaskEdit): Task {
  switch (edit.kind) {
    case 'priority': return { ...row, priority: edit.priority };
    case 'type': return { ...row, type: edit.type };
    case 'schedule': return applySchedule(row, edit.schedule);
    case 'label': return row.labels ? { ...row, labels: withLabel(row.labels, edit.label, edit.on) } : row;
    case 'status': return { ...row, statusId: edit.status.id, isCompleted: edit.completes };
    case 'collection': {
      const isDailyRow = row.collectionName !== undefined;
      return isDailyRow ? { ...movedToCollection(row, edit.collection), parentTaskId: undefined } : row;
    }
  }
}

export function editDetail(detail: TaskDetailDto, edit: TaskEdit): TaskDetailDto {
  const { task } = detail;
  switch (edit.kind) {
    case 'priority': return { ...detail, task: { ...task, priority: edit.priority } };
    case 'type': return { ...detail, task: { ...task, type: edit.type } };
    case 'schedule': return { ...detail, task: { ...task, ...edit.schedule, endTime: scheduleEnd(edit.schedule) } };
    case 'label': return { ...detail, task: { ...task, labels: withLabel(task.labels, edit.label, edit.on) } };
    case 'status': {
      const { id, name, color } = edit.status;
      return { ...detail, status: { id, name, color }, task: { ...task, statusId: id, isCompleted: edit.completes } };
    }
    case 'collection': {
      const { id, name, color } = edit.collection;
      return {
        ...detail,
        collection: { id, name, color },
        section: null,
        ancestors: [],
        task: { ...task, collectionId: id, sectionId: null, parentTaskId: null },
      };
    }
  }
}

const hasSameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function undoKeys<T extends object>(current: T, before: T, after: T): T {
  const undone = { ...current };
  for (const key of Object.keys(after) as (keyof T)[]) {
    if (!hasSameJson(before[key], after[key]) && hasSameJson(current[key], after[key])) undone[key] = before[key];
  }
  return undone;
}

function undoLabel(current: LabelSummary[], before: LabelSummary[], edit: Extract<TaskEdit, { kind: 'label' }>): LabelSummary[] {
  const had = before.some(({ id }) => id === edit.label.id);
  return withLabel(current, edit.label, had);
}

export function undoRowEdit(current: Task, before: Task, edit: TaskEdit): Task {
  if (edit.kind !== 'label') return undoKeys(current, before, editRow(before, edit));
  return current.labels && before.labels ? { ...current, labels: undoLabel(current.labels, before.labels, edit) } : current;
}

export function undoDetailEdit(current: TaskDetailDto, before: TaskDetailDto, edit: TaskEdit): TaskDetailDto {
  if (edit.kind === 'label') {
    return { ...current, task: { ...current.task, labels: undoLabel(current.task.labels, before.task.labels, edit) } };
  }
  const after = editDetail(before, edit);
  return { ...undoKeys(current, before, after), task: undoKeys(current.task, before.task, after.task) };
}
