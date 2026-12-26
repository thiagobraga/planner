import { useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { CalendarDisconnectDialog } from './CalendarDisconnectDialog';
import { CalendarSetupForm } from './CalendarSetupForm';
import { CalendarSyncDetails } from './CalendarSyncDetails';
import type { CalendarControls } from '../../hooks/useCalendarConnection';
import { useI18n } from '../../i18n/I18nContext';
import type { CalendarConnection } from '../../contracts/calendar';

interface ConnectedCalendarProps {
  connection: CalendarConnection;
  calendar: CalendarControls;
}

/** What a connected account offers in its current status, and the way out of it. */
export function ConnectedCalendar({ connection, calendar }: ConnectedCalendarProps) {
  const { t } = useI18n();
  const { status } = connection;
  const { disabled } = calendar;
  const disconnectRef = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);

  const disconnectButton = (
    <Button ref={disconnectRef} variant="destructive" size="md" disabled={disabled} onClick={() => setConfirming(true)}>
      {t('settings.calendar.disconnect')}
    </Button>
  );

  return (
    <>
      {status === 'setup' && (
        <CalendarSetupForm syncTasks={connection.syncTasks} calendar={calendar}>{disconnectButton}</CalendarSetupForm>
      )}
      {(status === 'active' || status === 'needs_reconnect') && (
        <CalendarSyncDetails connection={connection} calendar={calendar} />
      )}
      {status !== 'setup' && (
        <div className="flex flex-wrap gap-3">
          {status === 'needs_reconnect' && (
            <Button size="md" disabled={disabled} onClick={calendar.connect}>{t('settings.calendar.reconnect')}</Button>
          )}
          {status === 'calendar_missing' && (
            <Button size="md" disabled={disabled} onClick={calendar.recreate}>{t('settings.calendar.recreate')}</Button>
          )}
          {disconnectButton}
        </div>
      )}

      {confirming && (
        <CalendarDisconnectDialog
          deletableCalendar={status === 'active' ? connection.calendarName : null}
          onConfirm={(deleteCalendar) => {
            setConfirming(false);
            calendar.disconnect(deleteCalendar);
          }}
          onCancel={() => {
            setConfirming(false);
            disconnectRef.current?.focus();
          }}
        />
      )}
    </>
  );
}
