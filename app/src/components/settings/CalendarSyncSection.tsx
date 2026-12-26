import { useRef } from 'react';
import { Button } from '../ui/Button';
import { ConnectedCalendar } from './ConnectedCalendar';
import { useCalendarConnection, type CalendarControls } from '../../hooks/useCalendarConnection';
import { useI18n } from '../../i18n/I18nContext';
import type { CalendarConnection, CalendarConnectionStatus } from '../../contracts/calendar';
import type { TranslationKey } from '../../types/i18n';

const labelClass = 'm-0 text-[10px] leading-6 tracking-[0.12em] uppercase text-ink-light font-medium';

const STATUS_TEXT: Record<CalendarConnectionStatus, TranslationKey> = {
  setup: 'settings.calendar.setup',
  active: 'settings.calendar.active',
  needs_reconnect: 'settings.calendar.needsReconnect',
  calendar_missing: 'settings.calendar.missing',
};

/** One-way sync to a calendar in the user's Google account. Hidden when the server has no Google settings. */
export function CalendarSyncSection() {
  const { t } = useI18n();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const calendar = useCalendarConnection(() => headingRef.current?.focus());
  const { state, disabled } = calendar;

  if (state && !state.available) return null;

  return (
    <section
      className="space-y-3 border-b border-[var(--planner-settings-separator)] pb-6"
      aria-labelledby="calendar-sync-heading"
    >
      <div>
        <h3 id="calendar-sync-heading" ref={headingRef} tabIndex={-1} className={labelClass}>
          {t('settings.calendar.title')}
        </h3>
        <p className="m-0 text-[13px] leading-6 text-ink-light">{t('settings.calendar.description')}</p>
      </div>

      <CalendarStatus calendar={calendar} />

      {state?.connection && <ConnectedCalendar connection={state.connection} calendar={calendar} />}
      {state && !state.connection && (
        <Button size="md" disabled={disabled} onClick={calendar.connect}>{t('settings.calendar.connect')}</Button>
      )}
      {calendar.loadFailed && (
        <Button size="md" disabled={disabled} onClick={calendar.reload}>{t('settings.calendar.tryAgain')}</Button>
      )}
    </section>
  );
}

function CalendarStatus({ calendar }: { calendar: CalendarControls }) {
  const { t } = useI18n();
  const { state, online, loadFailed, notes } = calendar;
  const failure = loadFailed ? 'settings.calendar.loadFailed' : calendar.failure;

  const describe = (connection: CalendarConnection | null) => connection
    ? t(STATUS_TEXT[connection.status], { email: connection.googleEmail, name: connection.calendarName ?? '' })
    : t('settings.calendar.notConnected');

  return (
    <>
      <div role="status" className="text-sm leading-6 text-ink [&>p]:m-0">
        {!online && <p>{t('settings.calendar.offline')}</p>}
        {calendar.loading && <p>{t('common.loading')}</p>}
        {state && notes.map((note) => <p key={note}>{t(note)}</p>)}
        {state && <p>{describe(state.connection)}</p>}
      </div>
      {failure && <p role="alert" className="m-0 text-[13px] leading-6 text-danger-text">{t(failure)}</p>}
    </>
  );
}
