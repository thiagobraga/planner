import type { CSSProperties, ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchCollections } from '../../api/client';
import type { TaskDetailClaim, TaskDetailCollection, TaskDetailSection, TaskDetailStatus, TaskDetailTask } from '../../contracts/taskDetail';
import { useCollectionStatuses } from '../../hooks/useCollectionStatuses';
import { useTaskEdit } from '../../hooks/useTaskEdit';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../types/i18n';
import type { TaskEdit } from '../../types/taskEdit';
import type { DatePickerScreen } from '../../types/ui';
import { scheduleTimeText } from '../../utils/taskTime';
import { TagPicker } from '../TagPicker';
import { TaskDateMenuPanel } from '../taskDateMenuItem';
import { DeadlineChip, LabelChips, PriorityChip, RecurrenceChip, ScheduleChip } from '../TaskItemMeta';
import { collectionOptions, priorityOptions, statusOptions, TYPE_LABEL, typeOptions } from '../taskOptions';
import { CollectionChip, TaskMetaChip } from '../ui/Chip';
import { ProgressBar } from '../ui/ProgressBar';
import { DetailFields } from './DetailFields';
import { EditableProperty } from './EditableProperty';
import { TaskOptionList } from './TaskOptionList';

interface DetailPropertiesProps {
  task: TaskDetailTask;
  collection: TaskDetailCollection;
  section: TaskDetailSection | null;
  status: TaskDetailStatus | null;
  progress: { done: number; total: number };
  claim: TaskDetailClaim | null;
}

interface PickerProps {
  task: TaskDetailTask;
  pick: (edit: TaskEdit) => void;
  onDone: () => void;
}

/** Every property of the task, with the chips the task list uses. A value opens its picker; progress and claim only show. */
export function DetailProperties({ task, collection, section, status, progress, claim }: DetailPropertiesProps) {
  const { t, locale } = useI18n();
  const editTask = useTaskEdit();
  const pick = (edit: TaskEdit) => editTask(task, edit);
  const datePicker = (initialScreen?: DatePickerScreen) => (close: () => void) => (
    <TaskDateMenuPanel task={task} initialScreen={initialScreen} onSave={(schedule) => pick({ kind: 'schedule', schedule })} onClose={close} />
  );

  return (
    <section className="detail-properties" aria-label={t('detail.properties')}>
      <dl>
        <EditableProperty kind="menu" label="detail.status" placeholder="taskEdit.noStatus" value={status && <StatusChip status={status} />}>
          {(close) => <StatusPicker task={task} pick={pick} onDone={close} />}
        </EditableProperty>
        <EditableProperty
          kind="menu"
          label="detail.collection"
          value={<CollectionChip name={collection.name} color={collection.color} section={section?.name} />}
        >
          {(close) => <CollectionPicker task={task} pick={pick} onDone={close} />}
        </EditableProperty>
        <ReadOnlyProperty label="detail.progress">
          {progress.total === 0
            ? <span className="detail-muted">{t('detail.noSubtasks')}</span>
            : <ProgressBar done={progress.done} total={progress.total} className="flex-1" />}
        </ReadOnlyProperty>
        <EditableProperty kind="menu" label="detail.type" value={t(TYPE_LABEL[task.type])}>
          {(close) => <TaskOptionList options={typeOptions(task, pick, t)} onDone={close} />}
        </EditableProperty>
        <EditableProperty
          kind="panel"
          label="detail.dueDate"
          placeholder="detail.noDate"
          value={(task.dueDate || scheduleTimeText(task)) && <ScheduleChip date={task.dueDate} task={task} />}
        >
          {datePicker()}
        </EditableProperty>
        <EditableProperty
          kind="panel"
          label="detail.recurrence"
          placeholder="detail.noRecurrence"
          value={task.recurrenceRule && <RecurrenceChip rule={task.recurrenceRule} />}
        >
          {datePicker('repeat')}
        </EditableProperty>
        <EditableProperty
          kind="panel"
          label="detail.deadline"
          placeholder="detail.noDeadline"
          value={task.deadlineDate && <DeadlineChip date={task.deadlineDate} time={task.deadlineTime} />}
        >
          {datePicker('deadline')}
        </EditableProperty>
        <EditableProperty
          kind="menu"
          label="detail.priority"
          placeholder="detail.noPriority"
          value={task.priority >= 1 && task.priority <= 3 && <PriorityChip priority={task.priority} />}
        >
          {(close) => <TaskOptionList options={priorityOptions(task, pick, t)} onDone={close} />}
        </EditableProperty>
        <EditableProperty kind="panel" label="detail.labels" placeholder="detail.noTags" value={task.labels.length > 0 && <LabelChips labels={task.labels} />}>
          {() => <TagPicker selected={task.labels} onToggle={(label, on) => pick({ kind: 'label', label, on })} />}
        </EditableProperty>
        <ReadOnlyProperty label="customFields.title"><DetailFields task={task} /></ReadOnlyProperty>
        {claim && (
          <ReadOnlyProperty label="detail.claim">
            <span className="detail-claim">{t('detail.claimedBy', { label: claim.label })}</span>
            <span className="detail-muted">
              {t('detail.claimUntil', { time: new Date(claim.expiresAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })}
            </span>
          </ReadOnlyProperty>
        )}
      </dl>
    </section>
  );
}

function ReadOnlyProperty({ label, children }: { label: TranslationKey; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      <dt>{t(label)}</dt>
      <dd>{children}</dd>
    </>
  );
}

function StatusChip({ status }: { status: TaskDetailStatus }) {
  return (
    <span className="detail-status-chip" style={{ '--status-color': status.color } as CSSProperties}>
      <TaskMetaChip>{status.name}</TaskMetaChip>
    </span>
  );
}

function StatusPicker({ task, pick, onDone }: PickerProps) {
  const board = useCollectionStatuses(task.collectionId);
  if (board.isLoading || board.isError) return <PickerState failed={board.isError} />;
  return <TaskOptionList options={statusOptions(task, board, pick)} onDone={onDone} />;
}

function CollectionPicker({ task, pick, onDone }: PickerProps) {
  const { t } = useI18n();
  const { data: collections, isError } = useQuery({ queryKey: ['collections'], queryFn: fetchCollections });
  if (!collections) return <PickerState failed={isError} />;
  return <TaskOptionList options={collectionOptions(task, collections, pick, t)} onDone={onDone} />;
}

function PickerState({ failed }: { failed: boolean }) {
  const { t } = useI18n();
  return failed
    ? <p role="alert" className="detail-field-message detail-error-text detail-picker-state">{t('taskEdit.optionsLoadFailed')}</p>
    : <p role="status" className="detail-field-message detail-picker-state">{t('common.loading')}</p>;
}
