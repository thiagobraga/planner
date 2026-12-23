import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  apiCreateStatus,
  apiMoveTask,
  apiSetCollectionCompletionStatus,
  apiSeedStatuses,
  apiUpdateSection,
  apiUpdateStatus,
} from '../../api/client';
import { createTaskFromDraft } from '../../api/naturalInputCreate';
import { useI18n } from '../../i18n/I18nContext';
import { buildColumnId, buildColumns, columnDefaults, withHidden } from '../../utils/boardColumns';
import { columnScope, getGroupValue } from '../../utils/boardMove';
import type { BoardColumn as BoardColumnModel } from '../../types/board';
import type { NaturalInputSubmission } from '../../types/naturalInput';
import { useBoardColumnDrag } from '../../hooks/useBoardColumnDrag';
import { useBoardDrag } from '../../hooks/useBoardDrag';
import { ConfirmModal } from '../ConfirmModal';
import { ColumnDeleteModal } from './ColumnDeleteModal';
import { BoardView } from './BoardView';
import type { CollectionBoardProps } from '../../types/board';

export function CollectionBoard(props: CollectionBoardProps) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const seedRequested = useRef(false);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [pendingCompletionColumnId, setPendingCompletionColumnId] = useState<string | null>(null);
  const [boardTasks, setBoardTasks] = useState(props.tasks);
  const [boardOrder, setBoardOrder] = useState(props.boardOrder);
  const [completionStatusId, setCompletionStatusId] = useState(props.completionStatusId);

  useEffect(() => setBoardTasks(props.tasks), [props.tasks]);
  useEffect(() => setBoardOrder(props.boardOrder), [props.boardOrder]);
  useEffect(() => setCompletionStatusId(props.completionStatusId), [props.completionStatusId]);

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: props.queryKey }),
    [props.queryKey, queryClient],
  );

  useEffect(() => {
    // The seed creates default statuses and files status-less tasks; once both are done it is a
    // no-op, and posting anyway costs a write and a view refetch on every load.
    const filed = props.statuses.length > 0 && props.tasks.every((task) => task.statusId);
    if (props.groupBy !== 'status' || filed || seedRequested.current) return;
    seedRequested.current = true;
    apiSeedStatuses(props.collectionId)
      // A first load still in flight predates the seed, and invalidate alone would reuse it.
      .then(() => queryClient.cancelQueries({ queryKey: props.queryKey }))
      .then(() => queryClient.invalidateQueries({ queryKey: props.queryKey }))
      .catch(() => {
        seedRequested.current = false;
      });
  }, [props.collectionId, props.groupBy, props.queryKey, props.statuses.length, props.tasks, queryClient]);

  const projectedColumns = useMemo(() => {
    const build = (tasks: typeof boardTasks, order: typeof boardOrder) => buildColumns({
      groupBy: props.groupBy,
      tasks,
      statuses: props.statuses,
      completionStatusId,
      sections: props.sections,
      boardOrder: order,
      noSectionTitle: t('board.noSection'),
      priorityTitle: (priority) => t('board.priority', { priority }),
    });
    // Hidden counts come from what the server sent, so a drag keeps both totals right.
    return withHidden(build(boardTasks, boardOrder), build(props.tasks, props.boardOrder), props.columnTotals);
  }, [boardOrder, boardTasks, completionStatusId, props.boardOrder, props.columnTotals, props.groupBy, props.sections, props.statuses, props.tasks, t]);
  const [columns, setColumns] = useState(projectedColumns);
  useEffect(() => setColumns(projectedColumns), [projectedColumns]);

  const columnDrag = useBoardColumnDrag({
    collectionId: props.collectionId,
    groupBy: props.groupBy,
    columns,
    setColumns,
    statuses: props.statuses,
    sections: props.sections,
    onError: invalidate,
    deleteMessage: (groupBy, taskCount) => taskCount === 0
      ? t('board.deleteColumnEmptyMessage')
      : groupBy === 'section'
        ? t('board.deleteSectionColumnMessage', { count: String(taskCount) })
        : t('board.deleteStatusColumnMessage', { count: String(taskCount) }),
  });

  const { activeDragId } = useBoardDrag({
    tasks: boardTasks,
    boardOrder,
    groupBy: props.groupBy,
    collectionId: props.collectionId,
    statuses: props.statuses,
    sections: props.sections,
    completionStatusId,
    setTasks: setBoardTasks,
    setBoardOrder,
    onError: invalidate,
    onMoved: invalidate,
    onCardEntered: props.limits?.grow,
  });

  const reportError = useCallback((error: unknown) => {
    setBoardError(
      error instanceof ApiError || error instanceof Error
        ? error.message
        : t('board.columnUpdateError'),
    );
  }, [t]);

  const handleAddColumn = useCallback((name: string) => {
    setBoardError(null);
    apiCreateStatus(props.collectionId, { name })
      .then((status) => {
        setColumns((current) => [
          ...current,
          {
            id: `status:${status.id}`,
            value: status.id,
            title: status.name,
            color: status.color,
            isCompletionStatus: false,
            tasks: [],
          },
        ]);
        invalidate();
      })
      .catch(reportError);
  }, [invalidate, props.collectionId, reportError]);

  const handleCreateTask = useCallback(async (submission: NaturalInputSubmission, { value }: BoardColumnModel) => {
    const { collectionId, groupBy } = props;
    setBoardError(null);
    try {
      const created = await createTaskFromDraft(submission, { collectionId, ...columnDefaults(groupBy, value) });
      const landedIn = created.collectionId === collectionId
        ? columns.find((column) => column.id === buildColumnId(groupBy, getGroupValue(created, groupBy)))
        : undefined;
      // In a cut column the card goes right below the last one shown, or it stays unseen.
      if (landedIn?.hidden) {
        await apiMoveTask(created.id, {
          parentTaskId: null,
          collectionId,
          scope: columnScope(groupBy, collectionId, landedIn.value),
          position: landedIn.tasks.length,
          afterTaskId: landedIn.tasks.at(-1)?.id ?? null,
        });
      }
      if (landedIn) props.limits?.grow(landedIn.id);
      // Its own board can be open in the pane beside this one.
      else void queryClient.invalidateQueries({ queryKey: ['collection', created.collectionId] });
      await invalidate();
    } catch (error) {
      reportError(error);
      throw error;
    }
  }, [columns, invalidate, props, queryClient, reportError]);

  const handleRenameColumn = useCallback((columnId: string, name: string) => {
    const column = columns.find((candidate) => candidate.id === columnId);
    if (!column || typeof column.value !== 'string') return;
    const before = columns;
    setBoardError(null);
    setColumns((current) => current.map((candidate) => (
      candidate.id === columnId ? { ...candidate, title: name } : candidate
    )));
    const request = props.groupBy === 'status'
      ? apiUpdateStatus(column.value, { name })
      : apiUpdateSection(column.value, { name });
    request.then(invalidate).catch((error) => {
      setColumns(before);
      reportError(error);
    });
  }, [columns, invalidate, props.groupBy, reportError]);

  const handleRecolorColumn = useCallback((columnId: string, color: string) => {
    const column = columns.find((candidate) => candidate.id === columnId);
    if (!column || typeof column.value !== 'string' || props.groupBy !== 'status') return;
    const before = columns;
    setBoardError(null);
    setColumns((current) => current.map((candidate) => (
      candidate.id === columnId ? { ...candidate, color } : candidate
    )));
    apiUpdateStatus(column.value, { color }).then(invalidate).catch((error) => {
      setColumns(before);
      reportError(error);
    });
  }, [columns, invalidate, props.groupBy, reportError]);

  const markCompletion = useCallback((columnId: string) => {
    const column = columns.find((candidate) => candidate.id === columnId);
    if (!column || typeof column.value !== 'string') return;
    const statusId = column.value;
    setBoardError(null);
    apiSetCollectionCompletionStatus(props.collectionId, statusId)
      .then(() => {
        setColumns((current) => current.map((candidate) => ({
          ...candidate,
          isCompletionStatus: candidate.id === columnId,
        })));
        setCompletionStatusId(statusId);
        setPendingCompletionColumnId(null);
        invalidate();
      })
      .catch(reportError);
  }, [columns, invalidate, props.collectionId, reportError]);

  const handleMarkCompletion = useCallback((columnId: string) => {
    const column = columns.find((candidate) => candidate.id === columnId);
    if (!column) return;
    if (column.tasks.length > 0) {
      setPendingCompletionColumnId(columnId);
      return;
    }
    markCompletion(columnId);
  }, [columns, markCompletion]);

  const pendingCompletionColumn = columns.find((column) => column.id === pendingCompletionColumnId);

  if (props.groupBy === 'status' && props.statuses.length === 0) {
    return <div className="board-loading">{t('board.preparing')}</div>;
  }

  return (
    <>
      {boardError && <div role="alert" className="board-error">{boardError}</div>}
      <BoardView
        collectionId={props.collectionId}
        groupBy={props.groupBy}
        columns={columns}
        tasks={boardTasks}
        canAddColumn={props.groupBy === 'status'}
        onToggle={(taskId, completed) => {
          setBoardTasks((current) => current.map((task) => (
            task.id === taskId ? { ...task, isCompleted: completed } : task
          )));
          props.onToggle?.(taskId, completed);
        }}
        onAddColumn={handleAddColumn}
        onRenameColumn={handleRenameColumn}
        onRecolorColumn={handleRecolorColumn}
        onMarkCompletion={handleMarkCompletion}
        onDeleteColumn={columnDrag.openDeleteColumn}
        onLoadMore={props.limits?.loadMore}
        statuses={props.statuses}
        onUpdateStatusRoute={(statusId, patch) => {
          setBoardError(null);
          apiUpdateStatus(statusId, patch).then(invalidate).catch(reportError);
        }}
        onCreateTask={handleCreateTask}
        presentation={props.presentation ?? 'kanban'}
        taskListProps={{ ...props.taskListProps, activeDragId }}
      />
      {columnDrag.deleteModal && <ColumnDeleteModal {...columnDrag.deleteModal} />}
      <ConfirmModal
        isOpen={!!pendingCompletionColumn}
        title={t('board.markCompletion')}
        message={t('board.markCompletionMessage', { name: pendingCompletionColumn?.title ?? '' })}
        confirmLabel={t('common.confirm')}
        onConfirm={() => pendingCompletionColumnId && markCompletion(pendingCompletionColumnId)}
        onCancel={() => setPendingCompletionColumnId(null)}
      />
    </>
  );
}
