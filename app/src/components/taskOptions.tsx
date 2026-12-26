import type { ReactNode } from 'react';
import type { ApiCollection } from '../types/api';
import type { ContextMenuItem } from '../types/contextMenu';
import type { TranslationKey } from '../types/i18n';
import type { Task } from '../types/task';
import type { CollectionStatuses, EditableTask, TaskEdit } from '../types/taskEdit';
import { flattenCollections } from '../utils/collectionTree';
import { priorityClasses } from './taskPriorityClasses';

type Translate = (key: TranslationKey) => string;
type Pick = (edit: TaskEdit) => void;

export const TYPE_LABEL: Record<Task['type'], TranslationKey> = { task: 'detail.typeTask', note: 'detail.typeNote', event: 'detail.typeEvent' };

const NO_PRIORITY = 4;

function option(label: ReactNode, checked: boolean, onClick: () => void, rest: Partial<ContextMenuItem> = {}): ContextMenuItem {
  return { type: 'item', label, checked, onClick, ...rest };
}

function Dot({ color }: { color?: string }) {
  return (
    <span
      className={`w-1.75 h-1.75 rounded-full inline-block ${color ? 'filter-[saturate(0.55)]' : 'bg-transparent border border-ink/20'}`}
      style={{ backgroundColor: color }}
    />
  );
}

export function priorityOptions(task: EditableTask, pick: Pick, t: Translate): ContextMenuItem[] {
  return [1, 2, 3, NO_PRIORITY].map((priority) => option(
    priority === NO_PRIORITY ? t('common.none') : <span className={`${priorityClasses[priority]} font-bold lining-nums`}>P{priority}</span>,
    task.priority === priority,
    () => pick({ kind: 'priority', priority }),
  ));
}

export function typeOptions(task: EditableTask, pick: Pick, t: Translate): ContextMenuItem[] {
  return (Object.keys(TYPE_LABEL) as Task['type'][]).map((type) => option(t(TYPE_LABEL[type]), task.type === type, () => pick({ kind: 'type', type })));
}

export function statusOptions(task: EditableTask, { statuses, completionStatusId }: CollectionStatuses, pick: Pick): ContextMenuItem[] {
  return [...statuses].sort((a, b) => a.orderValue - b.orderValue).map((status) => option(
    status.name,
    task.statusId === status.id,
    () => pick({ kind: 'status', status, completes: status.id === completionStatusId }),
    { icon: <Dot color={status.color} /> },
  ));
}

/** Every collection, then "No collection", which files the task in the Inbox. */
export function collectionOptions(task: EditableTask, collections: ApiCollection[], pick: Pick, t: Translate): ContextMenuItem[] {
  const inbox = collections.find(({ isInbox }) => isInbox);
  return [
    ...flattenCollections(collections).map(({ id, name, color, depth }) => option(
      name,
      task.collectionId === id,
      () => pick({ kind: 'collection', collection: { id, name, color, isInbox: false } }),
      { depth, icon: <Dot color={color} /> },
    )),
    ...(inbox ? [option(
      t('contextMenu.noCollection'),
      task.collectionId === inbox.id,
      () => pick({ kind: 'collection', collection: inbox }),
      { icon: <Dot /> },
    )] : []),
  ];
}
