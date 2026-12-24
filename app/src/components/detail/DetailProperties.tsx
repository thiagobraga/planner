import type { CSSProperties, ReactNode } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type { TaskDetailClaim, TaskDetailCollection, TaskDetailSection, TaskDetailStatus, TaskDetailTask } from '../../contracts/taskDetail';
import type { TranslationKey } from '../../i18n/catalogs';
import { scheduleTimeText } from '../../utils/taskTime';
import { FieldChips } from '../FieldChips';
import { DeadlineChip, LabelChips, PriorityChip, RecurrenceChip, ScheduleChip } from '../TaskItemMeta';
import { CollectionChip, TaskMetaChip } from '../ui/Chip';
import { ProgressBar } from '../ui/ProgressBar';

const TYPE_LABEL: Record<TaskDetailTask['type'], TranslationKey> = { task: 'detail.typeTask', note: 'detail.typeNote', event: 'detail.typeEvent' };

/** Every property of the task, read only, with the chips the task list uses. */
export function DetailProperties({
  task,
  collection,
  section,
  status,
  progress,
  claim,
}: {
  task: TaskDetailTask;
  collection: TaskDetailCollection;
  section: TaskDetailSection | null;
  status: TaskDetailStatus | null;
  progress: { done: number; total: number };
  claim: TaskDetailClaim | null;
}) {
  const { t, locale } = useI18n();
  const property = (label: TranslationKey, value: ReactNode, placeholder?: TranslationKey) => (
    <>
      <dt>{t(label)}</dt>
      <dd>{value || (placeholder && <span className="detail-muted">{t(placeholder)}</span>)}</dd>
    </>
  );

  return (
    <section className="detail-properties" aria-label={t('detail.properties')}>
      <dl>
        {status && property('detail.status', <span className="detail-status-chip" style={{ '--status-color': status.color } as CSSProperties}><TaskMetaChip>{status.name}</TaskMetaChip></span>)}
        {property('detail.collection', <CollectionChip name={collection.name} color={collection.color} section={section?.name} />)}
        {property('detail.progress', progress.total === 0
          ? <span className="detail-muted">{t('detail.noSubtasks')}</span>
          : <ProgressBar done={progress.done} total={progress.total} className="flex-1" />)}
        {property('detail.type', t(TYPE_LABEL[task.type]))}
        {property('detail.dueDate', (task.dueDate || scheduleTimeText(task)) && <ScheduleChip date={task.dueDate} task={task} />, 'detail.noDate')}
        {property('detail.recurrence', task.recurrenceRule && <RecurrenceChip rule={task.recurrenceRule} />, 'detail.noRecurrence')}
        {property('detail.deadline', task.deadlineDate && <DeadlineChip date={task.deadlineDate} time={task.deadlineTime} />, 'detail.noDeadline')}
        {property('detail.priority', task.priority >= 1 && task.priority <= 3 && <PriorityChip priority={task.priority} />, 'detail.noPriority')}
        {property('detail.labels', task.labels.length > 0 && <LabelChips labels={task.labels} />, 'detail.noTags')}
        {task.fields.length > 0 && property('customFields.title', <FieldChips fields={task.fields} />)}
        {claim && property('detail.claim', (
          <>
            <span className="detail-claim">{t('detail.claimedBy', { label: claim.label })}</span>
            <span className="detail-muted">
              {t('detail.claimUntil', { time: new Date(claim.expiresAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })}
            </span>
          </>
        ))}
      </dl>
    </section>
  );
}
