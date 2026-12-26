import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarSyncSection } from '../CalendarSyncSection';
import {
  ApiError,
  apiConnectCalendar,
  apiDisconnectCalendar,
  apiRecreateCalendar,
  apiRetryCalendar,
  apiStartCalendar,
  apiUpdateCalendar,
  fetchCalendar,
  fetchCalendarCounts,
} from '../../../api/client';
import type { CalendarConnection, CalendarState } from '../../../contracts/calendar';

vi.mock('../../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/client')>()),
  fetchCalendar: vi.fn(),
  fetchCalendarCounts: vi.fn(),
  apiConnectCalendar: vi.fn(),
  apiStartCalendar: vi.fn(),
  apiUpdateCalendar: vi.fn(),
  apiRetryCalendar: vi.fn(),
  apiRecreateCalendar: vi.fn(),
  apiDisconnectCalendar: vi.fn(),
}));

const assign = vi.fn();
const originalLocation = window.location;

const NOT_CONNECTED: CalendarState = { available: true, connection: null };

function connected(changes: Partial<CalendarConnection> = {}): CalendarState {
  return {
    available: true,
    connection: {
      status: 'active',
      googleEmail: 'owner@gmail.com',
      calendarName: 'Planner',
      syncEvents: true,
      syncTasks: true,
      syncNotes: false,
      lastSyncedAt: '2026-12-25T13:30:00Z',
      waiting: 0,
      failedCount: 0,
      failedItems: [],
      ...changes,
    },
  };
}

const SETUP = connected({ status: 'setup', calendarName: null, lastSyncedAt: null });

function LocationProbe() {
  const { pathname, search } = useLocation();
  return <div data-testid="location">{pathname + search}</div>;
}

function renderSection(search = '') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/settings/integrations${search}`]}>
        <CalendarSyncSection />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function renderState(state: CalendarState, search?: string) {
  vi.mocked(fetchCalendar).mockResolvedValue(state);
  const view = renderSection(search);
  await waitFor(() => expect(screen.queryByText('Loading…')).not.toBeInTheDocument());
  return view;
}

const button = (name: string) => screen.getByRole('button', { name });
const status = () => screen.getByRole('status');
const apiError = (code: string, httpStatus: number) => new ApiError({ message: 'from the API', code, status: httpStatus });

beforeEach(() => {
  vi.mocked(fetchCalendarCounts).mockResolvedValue({ syncEvents: 3, syncTasks: 12, syncNotes: 5 });
  Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, assign } });
});

afterEach(() => {
  vi.resetAllMocks();
  act(() => onlineManager.setOnline(true));
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

describe('CalendarSyncSection: loading the state', () => {
  it('is hidden when the server has no Google settings', async () => {
    await renderState({ available: false, connection: null });
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('says that it is loading', async () => {
    vi.mocked(fetchCalendar).mockReturnValue(new Promise(() => {}));
    renderSection();
    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
  });

  it('offers to try again when the state cannot be loaded', async () => {
    vi.mocked(fetchCalendar).mockRejectedValueOnce(new Error('boom'));
    renderSection();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your Google Calendar connection.');

    vi.mocked(fetchCalendar).mockResolvedValue(NOT_CONNECTED);
    fireEvent.click(button('Try again'));
    expect(await screen.findByRole('button', { name: 'Connect' })).toBeEnabled();
  });

  it('says why nothing can be changed while offline', async () => {
    await renderState(connected());
    act(() => onlineManager.setOnline(false));
    expect(status()).toHaveTextContent('You are offline. You can change this when you are back online.');
    expect(button('Disconnect')).toBeDisabled();
    expect(screen.getByRole('switch')).toBeDisabled();

    act(() => onlineManager.setOnline(true));
    expect(button('Disconnect')).toBeEnabled();
  });

  it('does not say that it is loading when it was opened offline', async () => {
    onlineManager.setOnline(false);
    vi.mocked(fetchCalendar).mockResolvedValue(NOT_CONNECTED);
    renderSection();
    expect(status()).toHaveTextContent('You are offline.');
    expect(status()).not.toHaveTextContent('Loading…');

    act(() => onlineManager.setOnline(true));
    expect(await screen.findByRole('button', { name: 'Connect' })).toBeEnabled();
  });
});

describe('CalendarSyncSection: connecting', () => {
  it('says what Google receives and opens Google in the same tab', async () => {
    vi.mocked(apiConnectCalendar).mockResolvedValue({ url: 'https://accounts.google.com/o/oauth2/v2/auth?state=1' });
    await renderState(NOT_CONNECTED);
    expect(status()).toHaveTextContent('Not connected.');
    expect(screen.getByText(/Google receives only the title, date, time, duration and repeat rule/)).toBeInTheDocument();

    fireEvent.click(button('Connect'));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?state=1'));
  });

  it.each([
    ['cancelled', 'You cancelled at Google, so nothing changed.'],
    ['permission_missing', 'Google did not give the calendar permission, so nothing changed.'],
    ['other_account', 'That is a different Google account, so nothing changed.'],
    ['expired', 'The request to connect expired.'],
    ['failed', 'Google Calendar could not be connected.'],
  ])('explains the return from Google with "%s", once', async (result, message) => {
    await renderState(NOT_CONNECTED, `?calendar=${result}&task=t1`);
    expect(status()).toHaveTextContent(message);
    expect(screen.getByTestId('location')).toHaveTextContent('/settings/integrations?task=t1');
  });

  it('ignores a result it does not know', async () => {
    await renderState(NOT_CONNECTED, '?calendar=constructor');
    expect(status()).toHaveTextContent(/^Not connected\.$/);
  });

  it('clears the message about the return from Google with the next action', async () => {
    vi.mocked(apiConnectCalendar).mockRejectedValue(new Error('boom'));
    await renderState(NOT_CONNECTED, '?calendar=cancelled');
    fireEvent.click(button('Connect'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the change. Try again.');
    expect(status()).not.toHaveTextContent('You cancelled at Google');
  });
});

describe('CalendarSyncSection: finishing the setup', () => {
  it('sends events and tasks by default, never notes, to a calendar called Planner', async () => {
    vi.mocked(apiStartCalendar).mockResolvedValue(connected({ waiting: 15, lastSyncedAt: null }));
    await renderState(SETUP);
    expect(status()).toHaveTextContent('Connected to owner@gmail.com. Nothing is sent until you start syncing.');
    expect(await screen.findByText('Events: 3 · Tasks: 12')).toBeInTheDocument();

    fireEvent.click(button('Start syncing'));
    await waitFor(() => expect(status()).toHaveTextContent('Syncing to the calendar "Planner" of owner@gmail.com.'));
    expect(apiStartCalendar).toHaveBeenCalledWith({
      calendarName: 'Planner', syncEvents: true, syncTasks: true, syncNotes: false,
    });
    expect(screen.getByText('Not synced yet · Items waiting: 15')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Google Calendar' })).toHaveFocus();
  });

  it('starts with another name and without tasks', async () => {
    vi.mocked(apiStartCalendar).mockResolvedValue(connected());
    await renderState(SETUP);
    fireEvent.change(screen.getByRole('textbox', { name: 'Calendar name' }), { target: { value: ' Journal ' } });
    fireEvent.click(screen.getByRole('switch', { name: /Tasks with a date/ }));
    expect(await screen.findByText('Events: 3')).toBeInTheDocument();

    fireEvent.click(button('Start syncing'));
    await waitFor(() => expect(apiStartCalendar).toHaveBeenCalledWith({
      calendarName: 'Journal', syncEvents: true, syncTasks: false, syncNotes: false,
    }));
  });

  it('asks for a name instead of sending an empty one', async () => {
    await renderState(SETUP);
    const name = screen.getByRole('textbox', { name: 'Calendar name' });
    fireEvent.change(name, { target: { value: '  ' } });
    fireEvent.click(button('Start syncing'));
    expect(await screen.findByText('Write a name for the calendar.')).toBeInTheDocument();
    expect(name).toBeInvalid();
    expect(apiStartCalendar).not.toHaveBeenCalled();
  });

  it('still offers to start when the counts cannot be loaded', async () => {
    vi.mocked(fetchCalendarCounts).mockRejectedValue(new Error('boom'));
    await renderState(SETUP);
    expect(button('Start syncing')).toBeEnabled();
    expect(screen.queryByText(/Events:/)).not.toBeInTheDocument();
  });

  it('keeps what was typed when Google does not answer', async () => {
    vi.mocked(apiStartCalendar).mockRejectedValue(apiError('GOOGLE_UNAVAILABLE', 502));
    await renderState(SETUP);
    fireEvent.change(screen.getByRole('textbox', { name: 'Calendar name' }), { target: { value: 'Journal' } });
    fireEvent.click(button('Start syncing'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Google did not answer. Try again in a moment.');
    expect(screen.getByRole('textbox', { name: 'Calendar name' })).toHaveValue('Journal');
  });

  it('shows the current state instead of an error when another tab was faster', async () => {
    vi.mocked(apiStartCalendar).mockRejectedValue(apiError('CALENDAR_ALREADY_STARTED', 409));
    await renderState(SETUP);
    vi.mocked(fetchCalendar).mockResolvedValue(connected());
    fireEvent.click(button('Start syncing'));
    await waitFor(() => expect(status()).toHaveTextContent('Syncing to the calendar'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('CalendarSyncSection: connected', () => {
  it('shows the calendar, the last sync and nothing waiting', async () => {
    await renderState(connected());
    expect(status()).toHaveTextContent('Syncing to the calendar "Planner" of owner@gmail.com.');
    expect(screen.getByText(/^Last sync: Dec 25, 2026/)).not.toHaveTextContent('Items waiting');
    expect(screen.getByText(/Changes made in Google do not come back/)).toBeInTheDocument();
  });

  it('turns tasks off and shows the answer', async () => {
    vi.mocked(apiUpdateCalendar).mockResolvedValue(connected({ syncTasks: false, waiting: 12 }));
    await renderState(connected());
    const tasks = screen.getByRole('switch', { name: /Tasks with a date/ });
    expect(tasks).toBeChecked();

    fireEvent.click(tasks);
    await waitFor(() => expect(tasks).not.toBeChecked());
    expect(apiUpdateCalendar).toHaveBeenCalledWith({ syncTasks: false });
    expect(screen.getByText(/Items waiting: 12/)).toBeInTheDocument();
  });

  it('keeps the switch in place while the answer is on its way, and sends one change at a time', async () => {
    vi.mocked(apiUpdateCalendar).mockReturnValue(new Promise(() => {}));
    await renderState(connected());
    const tasks = screen.getByRole('switch', { name: /Tasks with a date/ });
    fireEvent.click(tasks);
    await waitFor(() => expect(button('Disconnect')).toBeDisabled());
    expect(tasks).toBeEnabled();

    fireEvent.click(tasks);
    await act(async () => {});
    expect(apiUpdateCalendar).toHaveBeenCalledTimes(1);
  });

  it('lists what Google refused and tries it again', async () => {
    vi.mocked(apiRetryCalendar).mockResolvedValue(connected({ waiting: 21 }));
    const failedItems = Array.from({ length: 20 }, (_, index) => ({ taskId: `t${index}`, title: `Item ${index}` }));
    await renderState(connected({ failedCount: 21, failedItems }));
    expect(screen.getByText('Google refused 21 item(s). Edit them, or try again.')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Items Google refused' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(21);
    expect(list).toHaveTextContent(/Item 19And 1 more$/);

    fireEvent.click(button('Try again'));
    await waitFor(() => expect(screen.queryByRole('list')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Google Calendar' })).toHaveFocus();
  });
});

describe('CalendarSyncSection: connections that stopped', () => {
  it('reconnects when Google refused the token, and says how much waits', async () => {
    vi.mocked(apiConnectCalendar).mockResolvedValue({ url: 'https://accounts.google.com/again' });
    await renderState(connected({ status: 'needs_reconnect', waiting: 4 }));
    expect(status()).toHaveTextContent('Google no longer accepts this connection. Reconnect owner@gmail.com to send what is waiting.');
    expect(screen.getByText(/Items waiting: 4/)).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();

    fireEvent.click(button('Reconnect'));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.google.com/again'));
  });

  it('creates a calendar again that was deleted in Google', async () => {
    vi.mocked(apiRecreateCalendar).mockResolvedValue(connected({ waiting: 15 }));
    await renderState(connected({ status: 'calendar_missing' }));
    expect(status()).toHaveTextContent('The calendar "Planner" no longer exists in Google. Your items here are safe.');

    fireEvent.click(button('Create it again'));
    await waitFor(() => expect(status()).toHaveTextContent('Syncing to the calendar'));
  });
});

describe('CalendarSyncSection: disconnecting', () => {
  const dialog = () => screen.getByRole('dialog', { name: 'Disconnect Google Calendar?' });
  const confirm = () => fireEvent.click(within(dialog()).getByRole('button', { name: 'Disconnect' }));

  it('asks first and keeps the calendar in Google unless told otherwise', async () => {
    vi.mocked(apiDisconnectCalendar).mockResolvedValue({ revoked: true, calendarDeleted: false });
    await renderState(connected());
    fireEvent.click(button('Disconnect'));
    expect(within(dialog()).getByRole('checkbox', { name: 'Also delete the calendar "Planner" in Google' })).not.toBeChecked();

    confirm();
    await waitFor(() => expect(status()).toHaveTextContent(/^Not connected\.$/));
    expect(apiDisconnectCalendar).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Google Calendar' })).toHaveFocus();
  });

  it('says what is left to do by hand when Google did not answer', async () => {
    vi.mocked(apiDisconnectCalendar).mockResolvedValue({ revoked: false, calendarDeleted: false });
    await renderState(connected());
    fireEvent.click(button('Disconnect'));
    fireEvent.click(within(dialog()).getByRole('checkbox'));
    confirm();
    await waitFor(() => expect(status()).toHaveTextContent('Not connected.'));
    expect(apiDisconnectCalendar).toHaveBeenCalledWith(true);
    expect(status()).toHaveTextContent('The calendar could not be deleted. Delete it in Google Calendar.');
    expect(status()).toHaveTextContent('Google did not confirm that the access ended. Remove it in your Google account too.');
  });

  it.each(['setup', 'needs_reconnect', 'calendar_missing'] as const)(
    'does not offer to delete a calendar it cannot reach (%s)',
    async (connectionStatus) => {
      await renderState(connected({ status: connectionStatus }));
      fireEvent.click(button('Disconnect'));
      expect(within(dialog()).queryByRole('checkbox')).not.toBeInTheDocument();
    },
  );

  it('keeps the keyboard inside the dialog and gives the focus back on Escape', async () => {
    await renderState(connected());
    fireEvent.click(button('Disconnect'));
    expect(within(dialog()).getByRole('checkbox')).toHaveFocus();
    fireEvent.keyDown(within(dialog()).getByRole('checkbox'), { key: 'Tab', shiftKey: true });
    expect(within(dialog()).getByRole('button', { name: 'Disconnect' })).toHaveFocus();

    fireEvent.keyDown(within(dialog()).getByRole('button', { name: 'Disconnect' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button('Disconnect')).toHaveFocus();
    expect(apiDisconnectCalendar).not.toHaveBeenCalled();
  });
});
