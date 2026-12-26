import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, CircleDot, Flag, Folder, Shapes, SlidersHorizontal, Tag, Trash2 } from 'lucide-react';
import { fetchCollections } from '../api/client';
import type { TaskDetailTask } from '../contracts/taskDetail';
import { useCollectionStatuses } from '../hooks/useCollectionStatuses';
import { useTaskDetailQuery } from '../hooks/useTaskDetailQuery';
import { useTaskEdit } from '../hooks/useTaskEdit';
import { useI18n } from '../i18n/I18nContext';
import type { Task } from '../types/task';
import type { CollectionStatuses, TaskEdit, TaskRowsSetter } from '../types/taskEdit';
import type { TaskIndentHandler, TaskIndentMenuContext } from '../types/taskIndent';
import { buildTaskMenuActions } from '../utils/taskMenuActions';
import { TaskFieldsMenu } from './detail/TaskFieldsMenu';
import { TagPicker } from './TagPicker';
import { buildSetDateMenuItem } from './taskDateMenuItem';
import { buildIndentMenuItems } from './taskIndentMenu';
import { collectionOptions, priorityOptions, statusOptions, typeOptions } from './taskOptions';
import { ContextMenu } from './ui/ContextMenu';

interface TaskContextMenuProps {
  menu: TaskIndentMenuContext;
  task: Task | undefined;
  setRows: TaskRowsSetter;
  /** The statuses of the task's collection, when the page has them. */
  statuses?: CollectionStatuses;
  onClose: () => void;
  onToggle: (taskId: string) => void;
  onAddAbove: (taskId: string) => void;
  onAddBelow: (taskId: string) => void;
  onIndent: TaskIndentHandler;
  onDelete: (taskId: string) => void;
}

/** The menu of a task row or card, the same on Daily, Inbox and Collections. */
export function TaskContextMenu({ menu, task, setRows, statuses: known, onClose, onToggle, onAddAbove, onAddBelow, onIndent, onDelete }: TaskContextMenuProps) {
  const { t } = useI18n();
  const editTask = useTaskEdit(setRows);
  const board = useCollectionStatuses(task?.collectionId, known);
  const { data: collections = [] } = useQuery({ queryKey: ['collections'], queryFn: fetchCollections });
  // Opening without the stage items would move the others under the pointer when they arrive.
  if (!task || board.isLoading) return null;

  const { taskId } = menu;
  const pick = (edit: TaskEdit) => editTask(task, edit);
  const statuses = statusOptions(task, board, pick);

  return (
    <ContextMenu
      caret
      position={menu.position}
      onClose={onClose}
      items={[
        ...buildTaskMenuActions({ task, ...board, t, onToggle: () => onToggle(taskId), onStatus: pick }),
        { type: 'item', label: t('detail.status'), icon: <CircleDot size={14} />, submenu: statuses, disabled: statuses.length === 0 },
        { type: 'item', label: t('contextMenu.collection'), icon: <Folder size={14} />, submenu: collectionOptions(task, collections, pick, t) },
        { type: 'item', label: t('detail.type'), icon: <Shapes size={14} />, submenu: typeOptions(task, pick, t) },
        buildSetDateMenuItem(t, task, (schedule) => pick({ kind: 'schedule', schedule })),
        { type: 'item', label: t('detail.priority'), icon: <Flag size={14} />, submenu: priorityOptions(task, pick, t) },
        {
          type: 'item',
          label: t('detail.labels'),
          icon: <Tag size={14} />,
          panel: () => (
            <WithDetail taskId={taskId}>
              {({ labels }) => <TagPicker selected={labels} onToggle={(label, on) => pick({ kind: 'label', label, on })} />}
            </WithDetail>
          ),
        },
        {
          type: 'item',
          label: t('taskEdit.customFields'),
          icon: <SlidersHorizontal size={14} />,
          panel: () => <WithDetail taskId={taskId}>{(detail) => <TaskFieldsMenu task={detail} />}</WithDetail>,
        },
        { type: 'separator' },
        { type: 'item', label: t('contextMenu.addAbove'), icon: <ArrowUp size={14} />, onClick: () => onAddAbove(taskId) },
        { type: 'item', label: t('contextMenu.addBelow'), icon: <ArrowDown size={14} />, onClick: () => onAddBelow(taskId) },
        ...buildIndentMenuItems(t, menu, onIndent),
        { type: 'separator' },
        { type: 'item', label: t('common.delete'), icon: <Trash2 size={14} />, destructive: true, onClick: () => onDelete(taskId) },
      ]}
    />
  );
}

/** Rows can lack the tags and hold an old copy of the fields, so both panels read the task itself. */
function WithDetail({ taskId, children }: { taskId: string; children: (task: TaskDetailTask) => ReactNode }) {
  const { t } = useI18n();
  const { data, isPending } = useTaskDetailQuery(taskId, { refetchOnMount: 'always' });
  if (data) return children(data.task);
  return isPending
    ? <p role="status" className="tag-picker-message">{t('common.loading')}</p>
    : <p role="alert" className="tag-picker-message tag-picker-message--error">{t('detail.loadFailed')}</p>;
}
