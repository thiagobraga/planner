import { Check, MoreHorizontal } from 'lucide-react';
import { useContext } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { TaskDragData } from '../../types/drag';
import { NO_DRAG_ATTR } from '../dnd/sensors';
import { BoardCardChecklist } from './BoardCardChecklist';
import { useI18n } from '../../i18n/I18nContext';
import type { BoardCardProps } from '../../types/board';
import { isOpenDetailsClick, isOpenDetailsKey } from '../../utils/detailOpen';
import { cancelPendingOpen, handleRowClick, openTaskDetails, useTaskDetailStore } from '../../stores/taskDetailStore';
import { isNativeContextMenu, isTouchContextMenu } from '../../utils/contextMenu';
import { DateDisplayContext } from '../../contexts/DateDisplayContext';
import { formatDueDate } from '../../utils/formatDueDate';
import { scheduleTimeText } from '../../utils/taskTime';
import { FieldChips } from '../FieldChips';
import { LabelChips, PriorityChip, ScheduleChip } from '../TaskItemMeta';
import { TaskMetaChip } from '../ui/Chip';

export function BoardCard({ task, subtasks, containerId = '', subtreeIds, progress, childCounts, onToggle, hideDueDate, onTaskContextMenu }: BoardCardProps) {
  const { locale, t } = useI18n();
  const dateFormat = useContext(DateDisplayContext);
  const cardDate = (task.completedAt ?? (!hideDueDate ? task.dueDate : null))?.slice(0, 10);
  const markedPriority = task.priority >= 1 && task.priority <= 3 ? task.priority : undefined;
  const selected = useTaskDetailStore((state) => state.taskId === task.id);
  const dragData: TaskDragData = {
    kind: 'task',
    taskId: task.id,
    parentTaskId: task.parentTaskId ?? null,
    collectionId: task.collectionId,
    sectionId: task.sectionId ?? null,
    dueDate: task.dueDate ?? null,
    depth: task.depth ?? 0,
    containerId,
    subtreeIds: subtreeIds ?? [task.id, ...subtasks.map((subtask) => subtask.id)],
  };
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: dragData,
  });
  return (
    <article
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`board-card ${isDragging ? 'is-dragging' : ''} ${selected ? 'is-selected' : ''}`}
      data-card-id={task.id}
      data-priority={markedPriority}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      onContextMenu={(event) => {
        if (isNativeContextMenu(event)) return;
        if (!onTaskContextMenu) return;
        event.preventDefault();
        if (isTouchContextMenu(event)) return;
        cancelPendingOpen();
        onTaskContextMenu(task.id, { x: event.clientX, y: event.clientY });
      }}
      onClick={(event) => {
        if (!isOpenDetailsClick(event)) return;
        const child = (event.target as HTMLElement).closest<HTMLElement>('[data-subtask-id]');
        const id = child?.dataset.subtaskId ?? task.id;
        const origin = event.currentTarget;
        const position = { x: event.clientX, y: event.clientY };
        handleRowClick(
          id,
          () => onTaskContextMenu?.(id, position),
          () => {
            window.getSelection()?.removeAllRanges();
            openTaskDetails(id, { origin, focusPanel: true });
          },
        );
      }}
      onKeyDown={(event) => {
        listeners?.onKeyDown?.(event);
        if (event.defaultPrevented) return;
        if (isOpenDetailsKey(event)) {
          event.preventDefault();
          openTaskDetails(task.id, { origin: event.currentTarget, focusPanel: true });
          return;
        }
        if (!onTaskContextMenu || !(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) return;
        event.preventDefault();
        cancelPendingOpen();
        const rect = event.currentTarget.getBoundingClientRect();
        onTaskContextMenu(task.id, { x: rect.left + 16, y: rect.top + 16 });
      }}
    >
      <div className="board-card-topline">
        <button
          type="button"
          className={`board-card-check ${task.isCompleted ? 'is-complete' : ''}`}
          {...{ [NO_DRAG_ATTR]: '' }}
          aria-label={task.isCompleted ? t('board.reopenTask') : t('board.completeTask')}
          onClick={() => onToggle?.(task.id, !task.isCompleted)}
        >
          {task.isCompleted && <Check size={9} strokeWidth={3} />}
        </button>
        <h3 className={task.isCompleted ? 'line-through opacity-60' : ''}>{task.title}</h3>
        {onTaskContextMenu && <button
          type="button"
          className="board-card-menu"
          {...{ [NO_DRAG_ATTR]: '' }}
          aria-label={t('board.moreOptions', { title: task.title })}
          onClick={(event) => {
            event.stopPropagation();
            cancelPendingOpen();
            const rect = event.currentTarget.getBoundingClientRect();
            onTaskContextMenu(task.id, { x: rect.right, y: rect.bottom });
          }}
        ><MoreHorizontal size={16} /></button>}
      </div>

      {task.description && <p className="board-card-description">{task.description}</p>}

      <BoardCardChecklist parentTask={task} tasks={subtasks} progress={progress} childCounts={childCounts} onToggle={onToggle} />

      {(cardDate || scheduleTimeText(task) || markedPriority || Boolean(task.labels?.length) || Boolean(task.fields?.length)) && (
        <footer className="board-card-date">
          {markedPriority && <PriorityChip priority={markedPriority} />}
          {task.completedAt ? (
            <TaskMetaChip primaryClassName="task-item-due-date">
              <Check size={12} aria-hidden="true" />
              {formatDueDate(cardDate!, locale, dateFormat)}
            </TaskMetaChip>
          ) : <ScheduleChip date={cardDate} task={task} />}
          {task.labels && task.labels.length > 0 && <LabelChips labels={task.labels} />}
          {task.fields && task.fields.length > 0 && <FieldChips fields={task.fields} />}
        </footer>
      )}
    </article>
  );
}
