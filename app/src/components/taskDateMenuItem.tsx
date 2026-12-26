import { Calendar } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiPostponePreview, apiPostponeTask } from '../api/client';
import type { ContextMenuItem } from '../types/contextMenu';
import { TaskDatePickerPanel } from './ui/TaskDatePickerPanel';
import type { ApiScheduleFields, Task, TaskSchedule } from '../types/task';
import type { TaskDateMenuPanelProps } from '../types/ui';
import type { TranslationKey } from '../types/i18n';

// Some views keep the API's full timestamp ("2026-10-15T00:00:00.000Z"); the picker works in date keys.
const dateKey = (value: string | null | undefined) => (value ? value.slice(0, 10) : null);

export function scheduleOf(task: ApiScheduleFields & { dueDate?: string | null }): TaskSchedule {
  return {
    dueDate: dateKey(task.dueDate),
    dueTime: task.dueTime ?? null,
    deadlineDate: dateKey(task.deadlineDate),
    deadlineTime: task.deadlineTime ?? null,
    durationMinutes: task.durationMinutes ?? null,
    recurrenceRule: task.recurrenceRule ?? null,
  };
}

// Daily, Inbox and Collections share the same task row menu entry.
export function buildSetDateMenuItem(
  t: (key: TranslationKey) => string,
  task: Task | undefined,
  onSave: (schedule: TaskSchedule) => void,
): ContextMenuItem {
  return {
    type: 'item',
    label: t('contextMenu.setDate'),
    icon: <Calendar size={14} />,
    disabled: !task,
    panel: (close) =>
      task && (
        <TaskDateMenuPanel task={task} onSave={onSave} onClose={close} />
      ),
  };
}

/** The date picker of a task, which can also postpone a repeating one. */
export function TaskDateMenuPanel({ task, initialScreen, onSave, onClose }: TaskDateMenuPanelProps) {
  const queryClient = useQueryClient();
  const schedule = scheduleOf(task);
  const postpone = async (dueDate: string) => {
    await apiPostponeTask(task.id, dueDate);
    for (const queryKey of [['daily'], ['inbox'], ['collection'], ['task-detail', task.id]]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };

  const canPostpone = Boolean(schedule.dueDate && schedule.recurrenceRule && !task.isCompleted);
  const { data: postponeDate } = useQuery({
    queryKey: ['postpone-preview', task.id, schedule.dueDate],
    queryFn: () => apiPostponePreview(task.id),
    enabled: canPostpone,
    staleTime: 0,
  });

  return (
    <TaskDatePickerPanel
      value={schedule}
      initialScreen={initialScreen}
      postponeDate={postponeDate}
      onSave={(next) => {
        onSave(next);
        onClose();
      }}
      onPostpone={canPostpone ? () => postpone(schedule.dueDate!) : undefined}
      onClose={onClose}
    />
  );
}
