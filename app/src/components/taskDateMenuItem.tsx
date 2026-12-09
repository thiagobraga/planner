import { Calendar } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiPostponePreview, apiPostponeTask } from '../api/client';
import type { ContextMenuItem } from '../types/contextMenu';
import { TaskDatePickerPanel } from './ui/TaskDatePickerPanel';
import type { Task, TaskSchedule } from '../types/task';
import type { TranslationKey } from '../i18n/catalogs';
import type { TaskDateMenuPanelProps } from '../types/ui';

// Some views keep the API's full timestamp ("2026-10-15T00:00:00.000Z"); the picker works in date keys.
const dateKey = (value: string | null | undefined) => (value ? value.slice(0, 10) : null);

export function scheduleOf(task: Task): TaskSchedule {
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
  onSave: (taskId: string, schedule: TaskSchedule) => void,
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

function TaskDateMenuPanel({ task, onSave, onClose }: TaskDateMenuPanelProps) {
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
      postponeDate={postponeDate}
      onSave={(next) => {
        onSave(task.id, next);
        onClose();
      }}
      onPostpone={canPostpone ? () => postpone(schedule.dueDate!) : undefined}
      onClose={onClose}
    />
  );
}
