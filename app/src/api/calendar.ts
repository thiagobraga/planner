import type {
  CalendarChoices,
  CalendarDisconnectResult,
  CalendarItemCounts,
  CalendarState,
} from '../contracts/calendar';
import { request } from './transport';

export async function fetchCalendar(): Promise<CalendarState> {
  return request<CalendarState>('/calendar');
}

export async function fetchCalendarCounts(): Promise<CalendarItemCounts> {
  return request<CalendarItemCounts>('/calendar/counts');
}

/** The answer is the Google page the browser has to open. */
export async function apiConnectCalendar(): Promise<{ url: string }> {
  return request<{ url: string }>('/calendar/connect', { method: 'POST' });
}

export async function apiStartCalendar(input: CalendarChoices & { calendarName: string }): Promise<CalendarState> {
  return request<CalendarState>('/calendar/start', { method: 'POST', body: JSON.stringify(input) });
}

export async function apiUpdateCalendar(choices: Partial<CalendarChoices>): Promise<CalendarState> {
  return request<CalendarState>('/calendar', { method: 'PATCH', body: JSON.stringify(choices) });
}

export async function apiRetryCalendar(): Promise<CalendarState> {
  return request<CalendarState>('/calendar/retry', { method: 'POST' });
}

export async function apiRecreateCalendar(): Promise<CalendarState> {
  return request<CalendarState>('/calendar/recreate', { method: 'POST' });
}

export async function apiDisconnectCalendar(deleteCalendar: boolean): Promise<CalendarDisconnectResult> {
  return request<CalendarDisconnectResult>('/calendar/disconnect', {
    method: 'POST',
    body: JSON.stringify({ deleteCalendar }),
  });
}
