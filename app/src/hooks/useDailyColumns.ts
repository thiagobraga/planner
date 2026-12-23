import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiMoveTask, fetchDaily } from '../api/client';
import type { DailyColumnsOptions } from '../types/dailyBoard';
import type { NaturalInputSubmission } from '../types/naturalInput';
import { toReorganizeSections } from '../utils/dailySections';

/** What a cut Daily board changes about adding a card and reorganizing the overdue ones. */
export function useDailyColumns({ daily, from, to, paged, limits, sections, setSections, toSections, todayKey, createCard, refreshDaily, reorg }: DailyColumnsOptions) {
  const qc = useQueryClient();

  const createInColumn = useCallback(async (submission: NaturalInputSubmission, dueDate?: string) => {
    const created = await createCard(submission, dueDate);
    const day = created.dueDate;
    if (!day || day < from || day > to) return;
    const columnId = `day:${day}`;
    const shown = (sections.find((section) => section.key === day)?.tasks ?? []).filter((task) => !task.parentTaskId);
    const cut = (daily?.columnTotals?.[columnId] ?? 0) > shown.length;
    // A new card sorts after the held-back ones, so pull it up below the last one shown.
    // The card is saved either way, so a failed move only refetches.
    if (cut) {
      await apiMoveTask(created.id, {
        parentTaskId: null,
        dueDate: day,
        scope: { kind: 'day', dueDate: day },
        position: shown.length,
        afterTaskId: shown.at(-1)?.id ?? null,
      }).catch(refreshDaily);
    }
    limits.grow(columnId);
  }, [createCard, daily, from, limits, refreshDaily, sections, to]);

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

  return { createInColumn, organize, cancelOrganize };
}
