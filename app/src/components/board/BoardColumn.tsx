import { useCallback, useMemo } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { ApiTask } from '../../types/api';
import { TaskList } from '../TaskList';
import type {
  BoardColumnDragData,
  BoardColumnDropData,
  BoardColumnHeaderDropData,
} from '../../types/drag';
import { buildSubtreeIndex, flattenTasks } from '../../utils/taskProjection';
import { BoardCard } from './BoardCard';
import { BoardCardComposer } from './BoardCardComposer';
import { LoadMoreButton } from './LoadMoreButton';
import { BoardColumnHeader } from './BoardColumnHeader';
import { TaskAddInput } from '../TaskAddInput';
import type { Task } from '../../types/task';
import { countChildren, leafProgress } from '../../utils/subtree';
import type { BoardColumnProps } from '../../types/board';

function asJournalTask(task: ApiTask): Task {
  return {
    ...task,
    parentTaskId: task.parentTaskId ?? undefined,
    dueDate: task.dueDate?.slice(0, 10),
    indent: task.depth,
  };
}

function columnTaskTree(roots: ApiTask[], allTasks: ApiTask[]): Task[] {
  const ids = new Set(roots.map((task) => task.id));
  let foundDescendant = true;
  while (foundDescendant) {
    foundDescendant = false;
    for (const task of allTasks) {
      if (!ids.has(task.id) && task.parentTaskId && ids.has(task.parentTaskId)) {
        ids.add(task.id);
        foundDescendant = true;
      }
    }
  }
  return allTasks.filter((task) => ids.has(task.id)).map(asJournalTask);
}

export function BoardColumn({
  collectionId,
  groupBy,
  column,
  allTasks,
  onToggle,
  onRename,
  onRecolor,
  onMarkCompletion,
  onDelete,
  onLoadMore,
  statuses,
  onUpdateStatusRoute,
  onCreate,
  presentation = 'kanban',
  taskListProps,
}: BoardColumnProps) {
  const subtreeIndex = useMemo(() => buildSubtreeIndex(flattenTasks(allTasks)), [allTasks]);
  const childCounts = useMemo(() => countChildren(allTasks), [allTasks]);
  const journalTasks = useMemo(() => columnTaskTree(column.tasks, allTasks), [allTasks, column.tasks]);
  const canEdit = groupBy === 'status' || (groupBy === 'section' && column.value !== null);
  const canReorder = groupBy !== 'priority' && column.value !== null;
  const dragData: BoardColumnDragData = {
    kind: 'board-column',
    columnId: column.id,
    collectionId,
    groupBy,
  };
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: column.id, data: dragData, disabled: !canReorder });

  const columnDropData: BoardColumnDropData = {
    kind: 'board-column',
    columnId: column.id,
    collectionId,
    groupBy,
    containerId: column.id,
  };
  const { setNodeRef: setColumnDropRef, isOver } = useDroppable({
    id: `column-drop:${column.id}`,
    data: columnDropData,
  });

  const headerDropData: BoardColumnHeaderDropData = {
    kind: 'board-column-header',
    columnId: column.id,
    collectionId,
    groupBy,
  };
  const { setNodeRef: setHeaderDropRef } = useDroppable({
    id: `column-header:${column.id}`,
    data: headerDropData,
    disabled: !canReorder,
  });
  const setHeaderRef = useCallback((node: HTMLElement | null) => {
    setActivatorNodeRef(node);
    setHeaderDropRef(node);
  }, [setActivatorNodeRef, setHeaderDropRef]);

  return (
    <section
      ref={setNodeRef}
      className={`board-column ${isDragging ? 'is-dragging' : ''} ${isOver ? 'is-over' : ''}`}
      data-column-id={column.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <BoardColumnHeader
        columnId={column.id}
        groupBy={groupBy}
        title={column.title}
        count={column.tasks.length + (column.hidden ?? 0)}
        color={column.color}
        isCompletionStatus={column.isCompletionStatus}
        canEdit={canEdit}
        dragHandleProps={canReorder ? { ...attributes, ...listeners } : undefined}
        setDragHandleRef={canReorder ? setHeaderRef : undefined}
        onRename={canEdit ? (name) => onRename?.(column.id, name) : undefined}
        onRecolor={groupBy === 'status' ? (color) => onRecolor?.(column.id, color) : undefined}
        onMarkCompletion={groupBy === 'status' ? () => onMarkCompletion?.(column.id) : undefined}
        onDelete={canEdit ? () => onDelete?.(column.id) : undefined}
        status={groupBy === 'status' ? statuses?.find((status) => status.id === column.value) : undefined}
        statuses={statuses}
        onUpdateRoute={typeof column.value === 'string' ? (patch) => onUpdateStatusRoute?.(column.value as string, patch) : undefined}
      />
      <div ref={setColumnDropRef} className={`board-column-cards ${presentation === 'kanban-list' ? 'board-column-lists' : ''}`}>
        {presentation === 'kanban-list' ? (
          <TaskList
            {...taskListProps}
            tasks={journalTasks}
            containerId={column.id}
            dropId={`board-list-drop:${column.id}`}
            dropData={columnDropData}
            onTaskToggle={(taskId) => {
              const task = allTasks.find((candidate) => candidate.id === taskId);
              if (task) onToggle?.(taskId, !task.isCompleted);
            }}
          />
        ) : (
          column.tasks.map((task) => (
            <BoardCard
              key={task.id}
              task={task}
              subtasks={allTasks.filter((candidate) => candidate.parentTaskId === task.id)}
              containerId={column.id}
              subtreeIds={subtreeIndex.get(task.id)}
              progress={leafProgress(task.id, allTasks)}
              childCounts={childCounts}
              onToggle={onToggle}
              onTaskContextMenu={taskListProps?.onRightClick}
            />
          ))
        )}
        {column.hidden ? <LoadMoreButton list={presentation === 'kanban-list'} onClick={() => onLoadMore?.(column.id)} /> : null}
        {onCreate && (presentation === 'kanban-list'
          ? <TaskAddInput onCreate={(submission) => onCreate(submission, column)} />
          : <BoardCardComposer onCreate={(submission) => onCreate(submission, column)} />)}
      </div>
    </section>
  );
}
