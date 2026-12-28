import { Check, Hash, Link2, Maximize2, PanelRight, RotateCcw } from 'lucide-react';
import { openTaskDetails, openTaskPage } from '../stores/taskDetailStore';
import { copyTaskId, copyTaskLink } from './shareTask';
import type { ContextMenuItem } from '../types/contextMenu';
import type { ApiStatus } from '../types/api';
import type { Task } from '../types/task';
import type { TaskEdit } from '../types/taskEdit';
import type { TranslationKey } from '../types/i18n';

export function resolveStageActions(task: Task, statuses: ApiStatus[], completionStatusId: string | null) {
  const none = { next: null, accept: null, reject: null };
  if (task.type === 'note' || task.type === 'event' || task.isCompleted || task.parentTaskId || (completionStatusId && task.statusId === completionStatusId)) return none;
  const sorted = [...statuses].sort((a, b) => a.orderValue - b.orderValue);
  const fallback = sorted.find((status) => status.id !== completionStatusId) ?? sorted[0];
  const current = sorted.find((status) => status.id === task.statusId) ?? (!task.statusId ? fallback : undefined);
  if (!current) return none;
  const find = (id: string | null) => sorted.find((status) => status.id === id) ?? null;
  const next = current.nextStatusMode === 'disabled' ? null
    : current.nextStatusMode === 'custom' ? find(current.nextStatusId)
      : sorted[sorted.indexOf(current) + 1] ?? null;
  return { next, accept: find(current.acceptStatusId), reject: find(current.rejectStatusId) };
}

export function buildTaskMenuActions({ task, statuses, completionStatusId, t, onToggle, onStatus }: {
  task: Task | undefined;
  statuses: ApiStatus[];
  completionStatusId: string | null;
  t: (key: TranslationKey, values?: Record<string, string | number>) => string;
  onToggle: () => void;
  onStatus: (edit: Extract<TaskEdit, { kind: 'status' }>) => void;
}): ContextMenuItem[] {
  if (!task) return [];
  const openItems: ContextMenuItem[] = [
    { type: 'item', label: t('detail.open'), icon: <PanelRight size={14} />, onClick: () => openDetailsFromMenu(task.id) },
    { type: 'item', label: t('detail.openPage'), icon: <Maximize2 size={14} />, onClick: () => openTaskPage(task.id) },
  ];
  const shareItems: ContextMenuItem[] = [
    { type: 'separator' },
    { type: 'item', label: t('detail.copyLink'), icon: <Link2 size={14} />, onClick: () => void copyTaskLink(task.id, t) },
    { type: 'item', label: t('detail.copyId'), icon: <Hash size={14} />, onClick: () => void copyTaskId(task.id, t) },
    { type: 'separator' },
  ];
  if (task.type === 'note' || task.type === 'event') return [...openItems, ...shareItems];
  const actions = resolveStageActions(task, statuses, completionStatusId);
  const moveTo = (status: ApiStatus) => () => onStatus({ kind: 'status', status, completes: status.id === completionStatusId });
  const items: ContextMenuItem[] = [
    ...openItems,
    { type: 'item', label: task.isCompleted ? t('contextMenu.reopen') : t('contextMenu.complete'), icon: task.isCompleted ? <RotateCcw size={14} /> : <Check size={14} />, onClick: onToggle },
  ];
  if (actions.next) items.push({ type: 'item', label: t('contextMenu.moveToStage', { stage: actions.next.name }), onClick: moveTo(actions.next) });
  if (actions.accept) items.push({ type: 'item', label: t('contextMenu.accept'), onClick: moveTo(actions.accept) });
  if (actions.reject) items.push({ type: 'item', label: t('contextMenu.reject'), onClick: moveTo(actions.reject) });
  return [...items, ...shareItems];
}

function openDetailsFromMenu(taskId: string): void {
  const origin = document.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(taskId)}"], [data-card-id="${CSS.escape(taskId)}"]`);
  openTaskDetails(taskId, { origin, focusPanel: true });
}
