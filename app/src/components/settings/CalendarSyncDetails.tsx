import { Button } from '../ui/Button';
import { CalendarTasksToggle } from './CalendarTasksToggle';
import { useI18n } from '../../i18n/I18nContext';
import type { CalendarConnection } from '../../contracts/calendar';

interface CalendarSyncDetailsProps {
  connection: CalendarConnection;
  disabled: boolean;
  onSyncTasksChange: (syncTasks: boolean) => void;
  onRetry: () => void;
}

/** What was sent, what waits and what Google refused. The controls need a connection Google still accepts. */
export function CalendarSyncDetails({ connection, disabled, onSyncTasksChange, onRetry }: CalendarSyncDetailsProps) {
  const { t, formatDate } = useI18n();
  const { status, lastSyncedAt, waiting, failedCount, failedItems, syncTasks } = connection;

  const progress = [
    lastSyncedAt
      ? t('settings.calendar.lastSync', { date: formatDate(new Date(lastSyncedAt), { dateStyle: 'medium', timeStyle: 'short' }) })
      : t('settings.calendar.neverSynced'),
    ...(waiting > 0 ? [t('settings.calendar.waiting', { count: waiting })] : []),
  ];

  return (
    <>
      <p className="m-0 text-[13px] leading-6 text-ink-light">{progress.join(' · ')}</p>
      {status === 'active' && failedCount > 0 && (
        <div className="space-y-1 text-[13px] leading-6 text-ink">
          <p className="m-0 text-danger-text">{t('settings.calendar.refused', { count: failedCount })}</p>
          <ul className="m-0 list-disc pl-6" aria-label={t('settings.calendar.refusedList')}>
            {failedItems.map(({ taskId, title }) => <li key={taskId} className="break-words">{title}</li>)}
          </ul>
          {failedCount > failedItems.length && (
            <p className="m-0 pl-6">{t('settings.calendar.refusedMore', { count: failedCount - failedItems.length })}</p>
          )}
          <Button size="md" disabled={disabled} onClick={onRetry}>{t('settings.calendar.tryAgain')}</Button>
        </div>
      )}
      {status === 'active' && (
        <CalendarTasksToggle checked={syncTasks} onChange={onSyncTasksChange} disabled={disabled} />
      )}
    </>
  );
}
