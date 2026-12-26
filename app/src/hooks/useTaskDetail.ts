import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiSetTaskCompleted, fetchTaskDetail } from '../api/client';
import { taskDetailQueryKey } from '../api/detailKeys';
import { createTaskFromDraft } from '../api/naturalInputCreate';
import { updateTaskFromDraft } from '../api/naturalInputUpdate';
import { useI18n } from '../i18n/I18nContext';
import { openTaskDetails, useTaskDetailStore } from '../stores/taskDetailStore';
import { getSocket, getSocketId } from '../utils/socket';
import { referencedTaskIds } from '../utils/documentContent';
import { refreshTaskViews } from '../utils/taskViews';
import { embeddedCoverage, flattenSubtree, leafProgress } from '../utils/subtree';
import { useDocumentDraft } from './useDocumentDraft';
import type { SyncEvent } from '../contracts/sync';
import type { TaskDetailDto } from '../contracts/taskDetail';
import type { CreateSubtask } from '../types/detail';
import type { NaturalInputSubmission } from '../types/naturalInput';

/**
 * Every task change refreshes the open item, this tab's own included: a row
 * completed in the list behind the panel must show here too.
 */
function useDetailRefresh() {
  const qc = useQueryClient();
  useEffect(() => {
    const socket = getSocket();
    const onSync = (event: SyncEvent) => {
      if (event.entityType === 'task') {
        const selfId = getSocketId();
        if (selfId && event.sourceId === selfId && event.eventType === 'updated') return;
        void qc.invalidateQueries({ queryKey: ['task-detail'] });
      } else if (event.entityType === 'status' || event.entityType === 'collection' || event.entityType === 'custom_field') {
        void qc.invalidateQueries({ queryKey: ['task-detail'] });
      }
    };
    socket.on('sync', onSync);
    return () => {
      socket.off('sync', onSync);
    };
  }, [qc]);
}

/** One item's data, unsaved description and actions, shared by the panel and the task page. */
export function useTaskDetail(taskId: string) {
  const { t } = useI18n();
  const qc = useQueryClient();
  useDetailRefresh();
  const query = useQuery({
    queryKey: taskDetailQueryKey(taskId),
    queryFn: () => fetchTaskDetail(taskId),
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 1,
  });
  const draft = useDocumentDraft(taskId);
  const { status, draft: unsaved } = draft.state;

  useEffect(() => {
    const failed = unsaved !== null && (status === 'error' || status === 'conflict');
    useTaskDetailStore.setState({ leaveGuard: failed ? () => window.confirm(t('detail.leaveConfirm')) : null });
    if (unsaved === null) return () => useTaskDetailStore.setState({ leaveGuard: null });
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      useTaskDetailStore.setState({ leaveGuard: null });
    };
  }, [status, unsaved, t]);

  const refresh = () => refreshTaskViews(qc);
  const toggle = (id: string, completed: boolean) => {
    void apiSetTaskCompleted(id, completed).catch(() => {}).finally(refresh);
  };

  // A refetch that fails keeps the old data, which is how a deletion is told apart from a bad link.
  const missing = query.error instanceof ApiError && query.error.status === 404;
  if (query.isPending) return { loaded: false as const, pending: true, message: t('detail.loading'), retry: null };
  if (missing) return { loaded: false as const, pending: false, message: t(query.data ? 'detail.deleted' : 'detail.notFound'), retry: null };
  if (!query.data) return { loaded: false as const, pending: false, message: t('detail.loadFailed'), retry: () => void query.refetch() };

  const detail = query.data;
  const rows = flattenSubtree(detail.task.id, detail.descendants);
  const embedded = referencedTaskIds(unsaved ?? draft.state.base?.content ?? draft.view.content ?? { type: 'doc' });
  const covered = embeddedCoverage(embedded, detail.descendants);
  const saveTitle = async (submission: NaturalInputSubmission) => {
    const { id, collectionId, dueDate, labels } = detail.task;
    try {
      const { labels: savedLabels } = await updateTaskFromDraft({ id, collectionId, dueDate: dueDate ?? undefined, labels }, submission);
      // The next edit adds its tags to these, and it can come before the refetch.
      if (savedLabels) {
        qc.setQueryData<TaskDetailDto>(taskDetailQueryKey(id), (current) => current && { ...current, task: { ...current.task, labels: savedLabels } });
      }
    } finally {
      await refresh();
    }
  };
  const createSubtask: CreateSubtask = async (submission) => {
    const created = await createTaskFromDraft(submission, { collectionId: detail.task.collectionId, parentTaskId: taskId });
    await refresh();
    return created.parentTaskId === taskId ? created.id : null;
  };

  return {
    loaded: true as const,
    detail,
    draft,
    draftReady: draft.view.key > 0 || unsaved !== null,
    rows,
    /** Subtasks with no block in the description. */
    otherRows: rows.filter((row) => !covered.has(row.item.id)),
    progress: leafProgress(detail.task.id, detail.descendants),
    references: {
      items: new Map(detail.descendants.map((entry) => [entry.id, entry])),
      embedded,
      onToggle: toggle,
      onOpen: (id: string) => openTaskDetails(id, { focusPanel: true }),
    },
    toggle,
    saveTitle,
    createSubtask,
  };
}
