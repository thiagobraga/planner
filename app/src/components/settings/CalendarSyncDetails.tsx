import { Button } from '../ui/Button';
import { CalendarTasksToggle } from './CalendarTasksToggle';
import type { CalendarControls } from '../../hooks/useCalendarConnection';
import { useI18n } from '../../i18n/I18nContext';
import type { CalendarConnection } from '../../contracts/calendar';

interface CalendarSyncDetailsProps {
  connection: CalendarConnection;
  calendar: CalendarControls;
}

/** What was sent, what waits and what Google refused. The controls need a connection Google still accepts. */
export function CalendarSyncDetails({ connection, calendar }: CalendarSyncDetailsProps) {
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
      <p className="text-[13px] leading-6 text-ink-light">{progress.join(' · ')}</p>
      {status === 'active' && failedCount > 0 && (
        <div className="text-[13px] leading-6 text-ink">
          <p className="text-danger-text">{t('settings.calendar.refused', { count: failedCount })}</p>
          <ul className="mb-2 list-disc pl-6" aria-label={t('settings.calendar.refusedList')}>
            {failedItems.map(({ taskId, title }) => <li key={taskId} className="break-words">{title}</li>)}
            {failedCount > failedItems.length && (
              <li className="list-none">{t('settings.calendar.refusedMore', { count: failedCount - failedItems.length })}</li>
            )}
          </ul>
          <Button size="md" disabled={calendar.disabled} onClick={calendar.retry}>{t('settings.calendar.tryAgain')}</Button>
        </div>
      )}
      {status === 'active' && (
        // Not disabled while a change is on its way: the switch would lose the keyboard focus.
        <CalendarTasksToggle checked={syncTasks} onChange={calendar.setSyncTasks} disabled={!calendar.online} />
      )}
    </>
  );
}
