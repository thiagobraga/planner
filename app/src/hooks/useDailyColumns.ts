import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiMoveTask, fetchDaily } from '../api/client';
import type { DailyColumnsOptions } from '../types/dailyBoard';
import type { NaturalInputSubmission } from '../types/naturalInput';
import type { Task } from '../types/task';
import { toReorganizeSections } from '../utils/dailySections';

/** What a cut Daily board changes about saving a card and reorganizing the overdue ones. */
export function useDailyColumns({ daily, from, to, paged, limits, sections, setSections, toSections, todayKey, createCard, commitEdit, refreshDaily, reorg }: DailyColumnsOptions) {
  const qc = useQueryClient();

  /** Shows a saved card on its day. Resolves to false when the board has no column for it. */
  const placeCard = useCallback(async ({ id, dueDate: day, parentTaskId }: Task) => {
    if (parentTaskId || !day || day < from || day > to) return false;
    const columnId = `day:${day}`;
    const shown = (sections.find((section) => section.key === day)?.tasks ?? []).filter((task) => !task.parentTaskId);
    const cut = (daily?.columnTotals?.[columnId] ?? 0) > shown.length;
    // A new card sorts after the held-back ones, so pull it up below the last one shown.
    // The card is saved either way, so a failed move only refetches.
    if (cut) {
      await apiMoveTask(id, {
        parentTaskId: null,
        dueDate: day,
        scope: { kind: 'day', dueDate: day },
        position: shown.length,
        afterTaskId: shown.at(-1)?.id ?? null,
      }).catch(refreshDaily);
    }
    limits.grow(columnId);
    return true;
  }, [daily, from, limits, refreshDaily, sections, to]);

  const createInColumn = useCallback(async (submission: NaturalInputSubmission, dueDate?: string) => {
    await placeCard(await createCard(submission, dueDate));
  }, [createCard, placeCard]);

  const editInColumn = useCallback(async (taskId: string, submission: NaturalInputSubmission) => {
    const before = sections.flatMap(({ tasks }) => tasks).find(({ id }) => id === taskId);
    const saved = await commitEdit(taskId, submission);
    // The totals of both columns changed.
    if (saved && saved.dueDate !== before?.dueDate && !(await placeCard(saved))) refreshDaily();
    return saved;
  }, [commitEdit, placeCard, refreshDaily, sections]);

  /** Reorganizing moves every overdue task, so it reads the whole range first. */
  const organize = useCallback(() => {
    if (!paged) {
      reorg.startPreview();
      return;
    }
    qc.fetchQuery({ queryKey: ['daily', from, to], queryFn: () => fetchDaily(from, to), staleTime: 0 })
      .then((view) => {
        const all = toSections(view);
        setSections(all);
        reorg.startPreview(toReorganizeSections(all, todayKey));
      })
      .catch(refreshDaily);
  }, [from, paged, qc, refreshDaily, reorg, setSections, to, toSections, todayKey]);

  const cancelOrganize = useCallback(() => {
    reorg.cancelReorganize();
    if (paged && daily) setSections(toSections(daily));
  }, [daily, paged, reorg, setSections, toSections]);

  return { createInColumn, editInColumn, organize, cancelOrganize };
}
