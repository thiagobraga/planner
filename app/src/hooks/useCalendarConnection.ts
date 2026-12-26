import { useEffect, useState, useSyncExternalStore } from 'react';
import { onlineManager, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import {
  ApiError,
  apiConnectCalendar,
  apiDisconnectCalendar,
  apiRecreateCalendar,
  apiRetryCalendar,
  apiStartCalendar,
  apiUpdateCalendar,
  fetchCalendar,
} from '../api/client';
import { CALENDAR_KEY } from '../api/detailKeys';
import type { CalendarConnectResult, CalendarState } from '../contracts/calendar';
import type { TranslationKey } from '../types/i18n';

const subscribeToOnline = (onChange: () => void) => onlineManager.subscribe(onChange);
const isOnline = () => onlineManager.isOnline();

/** What went differently than asked. A plain "connected" shows in the state itself. */
const RETURN_NOTES: Record<CalendarConnectResult, TranslationKey[]> = {
  connected: [],
  cancelled: ['settings.calendar.cancelled'],
  permission_missing: ['settings.calendar.permissionMissing'],
  other_account: ['settings.calendar.otherAccount'],
  expired: ['settings.calendar.expired'],
  failed: ['settings.calendar.connectFailed'],
};

const isConnectResult = (value: string | null): value is CalendarConnectResult =>
  value !== null && Object.hasOwn(RETURN_NOTES, value);

/** Reads how the visit to Google ended, then drops it from the URL so a reload does not repeat it. */
function useReturnNotes(): TranslationKey[] {
  const [params, setParams] = useSearchParams();
  const [result] = useState(() => params.get('calendar'));

  useEffect(() => {
    if (!params.has('calendar')) return;
    setParams((current) => {
      current.delete('calendar');
      return current;
    }, { replace: true });
  }, [params, setParams]);

  return isConnectResult(result) ? RETURN_NOTES[result] : [];
}

function failureMessage(error: Error | null): TranslationKey | null {
  if (!error) return null;
  if (error instanceof ApiError) {
    if (error.code === 'GOOGLE_UNAVAILABLE') return 'settings.calendar.googleUnavailable';
    // The connection changed elsewhere, and the state loaded again says how.
    if (error.status === 404 || error.status === 409) return null;
  }
  return 'settings.calendar.saveFailed';
}

type CalendarActionName = 'connect' | 'start' | 'change' | 'retry' | 'recreate' | 'disconnect';

interface CalendarAction {
  name: CalendarActionName;
  /** Null when there is no new state, because the browser is leaving for Google. */
  call: () => Promise<CalendarState | null>;
}

/**
 * The Google Calendar connection and what the user can do with it, one action
 * at a time. `onControlsReplaced` runs after an action that removes the button
 * it started from, so that the focus can go somewhere.
 */
export function useCalendarConnection(onControlsReplaced: () => void) {
  const qc = useQueryClient();
  const online = useSyncExternalStore(subscribeToOnline, isOnline);
  const [notes, setNotes] = useState<TranslationKey[]>(useReturnNotes());
  const query = useQuery({ queryKey: CALENDAR_KEY, queryFn: fetchCalendar });

  const action = useMutation({
    mutationFn: ({ call }: CalendarAction) => call(),
    onMutate: () => setNotes([]),
    onSuccess: (state) => {
      if (state) qc.setQueryData<CalendarState>(CALENDAR_KEY, state);
    },
    onError: () => qc.invalidateQueries({ queryKey: CALENDAR_KEY }),
  });

  const replaceControls = (name: CalendarActionName, call: CalendarAction['call']) =>
    action.mutate({ name, call }, { onSuccess: onControlsReplaced });

  return {
    state: query.data,
    loading: query.isLoading,
    loadFailed: query.isLoadingError,
    reload: () => void query.refetch(),
    online,
    disabled: !online || action.isPending,
    pending: action.isPending ? action.variables.name : null,
    notes,
    failure: failureMessage(action.error),

    connect: () => action.mutate({
      name: 'connect',
      call: async () => {
        window.location.assign((await apiConnectCalendar()).url);
        return null;
      },
    }),
    start: (calendarName: string, syncTasks: boolean) => replaceControls('start', () =>
      apiStartCalendar({ calendarName, syncEvents: true, syncTasks, syncNotes: false })),
    setSyncTasks: (syncTasks: boolean) => {
      if (!action.isPending) action.mutate({ name: 'change', call: () => apiUpdateCalendar({ syncTasks }) });
    },
    retry: () => replaceControls('retry', apiRetryCalendar),
    recreate: () => replaceControls('recreate', apiRecreateCalendar),
    disconnect: (deleteCalendar: boolean) => replaceControls('disconnect', async () => {
      const { revoked, calendarDeleted } = await apiDisconnectCalendar(deleteCalendar);
      const leftInGoogle: TranslationKey[] = [];
      if (deleteCalendar && !calendarDeleted) leftInGoogle.push('settings.calendar.notDeleted');
      if (!revoked) leftInGoogle.push('settings.calendar.notRevoked');
      setNotes(leftInGoogle);
      return { available: true, connection: null };
    }),
  };
}

export type CalendarControls = ReturnType<typeof useCalendarConnection>;
