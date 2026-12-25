import type { ReactNode } from 'react';
import { useContext } from 'react';
import { AlarmClock, Calendar, Repeat } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { LabelSummary } from '../types/api';
import type { RecurrenceRule, Task } from '../types/task';
import { formatDueDate } from '../utils/formatDueDate';
import { recurrenceChipLabel, recurrenceSummary } from '../utils/recurrenceSummary';
import { DateDisplayContext } from '../contexts/DateDisplayContext';
import { scheduleTimeText } from '../utils/taskTime';
import { priorityClasses } from './taskPriorityClasses';
import { FieldChips } from './FieldChips';
import { TaskMetaChip } from './ui/Chip';
import './TaskItemMeta.css';

interface TaskItemMetaProps {
  task: Task;
  hideDueDate?: boolean;
  collectionBadge?: ReactNode;
}

type ScheduleFields = Pick<Task, 'dueTime' | 'endTime' | 'durationMinutes'>;

/** Date with its time window, or the time or duration alone; nothing when the task has none of them. */
export function ScheduleChip({ date, task }: { date: string | null | undefined; task: ScheduleFields }) {
  const { locale } = useI18n();
  const dateDisplayFormat = useContext(DateDisplayContext);
  const dateText = date ? formatDueDate(date, locale, dateDisplayFormat) : null;
  const timeText = scheduleTimeText(task);
  const timeClassName = task.dueTime ? 'task-item-time' : 'task-item-duration';
  if (!dateText && !timeText) return null;

  return (
    <span className="task-item-schedule h-6 inline-flex items-center shrink-0">
      {dateText && timeText ? (
        <TaskMetaChip
          primaryClassName="task-item-due-date"
          secondary={timeText}
          secondaryClassName={timeClassName}
        >
          <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
          {dateText}
        </TaskMetaChip>
      ) : dateText ? (
        <TaskMetaChip primaryClassName="task-item-due-date">
          <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
          {dateText}
        </TaskMetaChip>
      ) : (
        <TaskMetaChip primaryClassName={timeClassName}>
          {timeText}
        </TaskMetaChip>
      )}
    </span>
  );
}

export function RecurrenceChip({ rule }: { rule: RecurrenceRule }) {
  const { locale } = useI18n();
  return (
    <span
      className="task-item-repeat h-6 inline-flex items-center shrink-0"
      title={recurrenceSummary(rule, locale)}
    >
      <TaskMetaChip>
        <Repeat className="w-3 h-3 shrink-0" aria-hidden="true" />
        {recurrenceChipLabel(rule, locale)}
      </TaskMetaChip>
    </span>
  );
}

export function DeadlineChip({ date, time }: { date: string; time?: string | null }) {
  const { locale, t } = useI18n();
  const dateDisplayFormat = useContext(DateDisplayContext);
  return (
    <span
      className="task-item-deadline h-6 inline-flex items-center shrink-0"
      title={t('task.deadline')}
    >
      <TaskMetaChip textClassName="text-danger-text">
        <AlarmClock className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>
          {formatDueDate(date, locale, dateDisplayFormat)}
          {time && ` ${time}`}
        </span>
      </TaskMetaChip>
    </span>
  );
}

export function PriorityChip({ priority }: { priority: number }) {
  return (
    <span className="task-item-priority h-6 inline-flex items-center shrink-0">
      <TaskMetaChip textClassName={`${priority === 2 ? 'text-priority-2-bright' : priorityClasses[priority]} font-bold lining-nums`}>
        <span className="text-[12px] tracking-[0.12em]">!{priority}</span>
      </TaskMetaChip>
    </span>
  );
}

export function LabelChips({ labels }: { labels: LabelSummary[] }) {
  return (
    <span className="task-item-labels inline-flex flex-wrap items-center gap-x-1.5">
      {labels.map((label) => (
        <span key={label.id} className="h-6 inline-flex items-center shrink-0">
          <TaskMetaChip className="task-item-label-chip">
            <span>
              <span aria-hidden="true" className="filter-[saturate(0.55)]" style={{ color: label.color }}>#</span>
              {label.name}
            </span>
          </TaskMetaChip>
        </span>
      ))}
    </span>
  );
}

/** Task row metadata pills in canonical order: date/hour, repeat, deadline, priority, collection, tags, custom fields. */
export function TaskItemMeta({ task, hideDueDate, collectionBadge }: TaskItemMetaProps) {
  const dueDate = hideDueDate ? null : task.dueDate;
  const showPriority = task.priority >= 1 && task.priority <= 3;
  const hasLabels = Boolean(task.labels && task.labels.length > 0);
  const hasFields = Boolean(task.fields?.length);

  if (
    !dueDate &&
    !scheduleTimeText(task) &&
    !task.recurrenceRule &&
    !task.deadlineDate &&
    !showPriority &&
    !collectionBadge &&
    !hasLabels &&
    !hasFields
  ) {
    return null;
  }

  return (
    <span className="task-item-meta inline-flex flex-wrap items-center gap-x-1.5 ml-1.5 min-w-0">
      <ScheduleChip date={dueDate} task={task} />
      {task.recurrenceRule && <RecurrenceChip rule={task.recurrenceRule} />}
      {task.deadlineDate && <DeadlineChip date={task.deadlineDate} time={task.deadlineTime} />}
      {showPriority && <PriorityChip priority={task.priority} />}
      {collectionBadge && (
        <span className="task-item-collection h-6 inline-flex items-center shrink-0">{collectionBadge}</span>
      )}
      {hasLabels && <LabelChips labels={task.labels!} />}
      {hasFields && <FieldChips fields={task.fields!} />}
    </span>
  );
}
