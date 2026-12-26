import { useId, useState, type SubmitEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { CalendarTasksToggle } from './CalendarTasksToggle';
import { fetchCalendarCounts } from '../../api/client';
import { useI18n } from '../../i18n/I18nContext';

const DEFAULT_NAME = 'Planner';
const MAX_NAME_LENGTH = 100;

interface CalendarSetupFormProps {
  syncTasks: boolean;
  disabled: boolean;
  starting: boolean;
  onStart: (calendarName: string, syncTasks: boolean) => void;
}

/** The last step before anything is sent: the calendar's name, and whether tasks go too. */
export function CalendarSetupForm({ syncTasks, disabled, starting, onStart }: CalendarSetupFormProps) {
  const { t } = useI18n();
  const nameId = useId();
  const [name, setName] = useState(DEFAULT_NAME);
  const [nameMissing, setNameMissing] = useState(false);
  const [withTasks, setWithTasks] = useState(syncTasks);
  const { data: counts } = useQuery({ queryKey: ['calendar-counts'], queryFn: fetchCalendarCounts, staleTime: 0 });

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const calendarName = name.trim();
    setNameMissing(!calendarName);
    if (calendarName) onStart(calendarName, withTasks);
  };

  return (
    <form className="space-y-3" noValidate onSubmit={submit}>
      <div>
        <label htmlFor={nameId} className="text-[13px] leading-6 text-ink-light">{t('settings.calendar.name')}</label>
        <Input
          id={nameId}
          value={name}
          maxLength={MAX_NAME_LENGTH}
          aria-invalid={nameMissing}
          error={nameMissing}
          errorText={t('settings.calendar.nameMissing')}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <CalendarTasksToggle checked={withTasks} onChange={setWithTasks} disabled={disabled} />
      <div className="text-[13px] leading-6 text-ink-light [&>p]:m-0">
        {counts && (
          <p>
            {[
              t('settings.calendar.eventCount', { count: counts.syncEvents }),
              ...(withTasks ? [t('settings.calendar.taskCount', { count: counts.syncTasks })] : []),
            ].join(' · ')}
          </p>
        )}
        <p>{t('settings.calendar.history')}</p>
      </div>
      <Button type="submit" variant="primary" size="md" disabled={disabled}>
        {t(starting ? 'settings.calendar.starting' : 'settings.calendar.start')}
      </Button>
    </form>
  );
}
