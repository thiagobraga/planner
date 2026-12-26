import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SettingsPage } from '../SettingsPage';
import { apiUpdatePreferences, fetchCalendar, fetchPreferences } from '../../api/client';
import type { Preferences } from '../../types/api';
import { ensureFontLoaded } from '../../utils/fontLoader';

const mockFetchPreferences = vi.mocked(fetchPreferences);
const mockUpdatePreferences = vi.mocked(apiUpdatePreferences);
const mockEnsureFontLoaded = vi.mocked(ensureFontLoaded);
const originalSupportedValuesOf = (Intl as typeof Intl & {
  supportedValuesOf?: (key: 'timeZone') => string[];
}).supportedValuesOf;
const originalDateTimeFormat = Intl.DateTimeFormat;

const basePreferences: Preferences = {
  userId: 'user-1',
  locale: 'en',
  timeZone: 'Europe/London',
  weekStart: 'sunday',
  theme: 'system',
  notificationsEnabled: true,
  font: 'lora',
  showDots: true,
  background: 'beige',
  smallCaps: false,
  hideCompletedTasks: false,
  showNotes: true,
  collapsedCollectionIds: [],
  boardViewModes: {},
};

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchPreferences: vi.fn(),
  apiUpdatePreferences: vi.fn(),
  fetchCalendar: vi.fn(),
  fetchApiTokens: async () => [],
  fetchConnectedApps: async () => [],
  fetchActivity: async () => ({ events: [], nextCursor: null }),
}));

vi.mock('../../utils/fontLoader', () => ({
  ensureFontLoaded: vi.fn(),
}));

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="settings-location">{location.pathname}</output>;
}

function renderPage(initialPath = '/settings') {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/settings" element={<Navigate to="/settings/general" replace />} />
          <Route
            path="/settings/:section"
            element={
              <>
                <SettingsPage />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function mockIntl() {
  Object.defineProperty(Intl, 'supportedValuesOf', {
    configurable: true,
    value: vi.fn(() => ['America/New_York', 'America/Los_Angeles', 'Europe/London']),
  });

  Object.defineProperty(Intl, 'DateTimeFormat', {
    configurable: true,
    value: vi.fn(() => ({
      resolvedOptions: () => ({ timeZone: 'America/Sao_Paulo' }),
    })),
  });
}

beforeEach(() => {
  mockFetchPreferences.mockReset();
  mockUpdatePreferences.mockReset();
  mockEnsureFontLoaded.mockReset();
  mockFetchPreferences.mockResolvedValue(basePreferences);
  mockUpdatePreferences.mockImplementation(async (patch) => ({ ...basePreferences, ...patch }));
  mockIntl();
});

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(Intl, 'supportedValuesOf', {
    configurable: true,
    value: originalSupportedValuesOf,
  });
  Object.defineProperty(Intl, 'DateTimeFormat', {
    configurable: true,
    value: originalDateTimeFormat,
  });
});

describe('SettingsPage', () => {
  it('offers Google Calendar under Integrations', async () => {
    vi.mocked(fetchCalendar).mockResolvedValue({ available: true, connection: null });
    renderPage('/settings/integrations');
    const section = await screen.findByRole('region', { name: 'Google Calendar' });
    expect(await within(section).findByRole('button', { name: 'Connect' })).toBeEnabled();
  });

  it('loads optional font previews only after Appearance opens', async () => {
    renderPage('/settings/general');
    const [appearanceTab] = await screen.findAllByRole('tab', { name: 'Appearance' });
    expect(mockEnsureFontLoaded).not.toHaveBeenCalled();
    fireEvent.click(appearanceTab);
    await screen.findByRole('heading', { name: 'Appearance' });
    await waitFor(() => expect(mockEnsureFontLoaded).toHaveBeenCalledWith('playpen'));
    expect(mockEnsureFontLoaded).toHaveBeenCalledWith('hubballi');
  });

  it('saves the selected navigation style from General', async () => {
    renderPage('/settings/general');

    const group = await screen.findByRole('radiogroup', { name: 'Navigation style' });
    expect(within(group).getByRole('radio', { name: 'Text right' })).toBeChecked();
    fireEvent.click(within(group).getByRole('radio', { name: 'Text below' }));

    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledWith({ navStyle: 'icon-top' }));
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Text below' })).toBeChecked());
  });

  it('restores the saved navigation style and explains a failed save', async () => {
    mockUpdatePreferences.mockRejectedValue(new Error('Save failed'));
    renderPage('/settings/general');

    const group = await screen.findByRole('radiogroup', { name: 'Navigation style' });
    fireEvent.click(within(group).getByRole('radio', { name: 'Text only' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save navigation style. Try again.');
    expect(within(group).getByRole('radio', { name: 'Text right' })).toBeChecked();
  });

  it('defaults to the General panel and exposes its canonical URL', async () => {
    renderPage();

    await screen.findByLabelText('Time zone');
    const [generalTab] = screen.getAllByRole('tab', { name: 'General' });
    const [appearanceTab] = screen.getAllByRole('tab', { name: 'Appearance' });

    expect(generalTab).toHaveAttribute('aria-selected', 'true');
    expect(appearanceTab).toHaveAttribute('aria-selected', 'false');
    const generalHeading = screen.getByRole('heading', { name: 'General' });
    const languageHeading = screen.getByRole('heading', { name: 'Language' });

    expect(generalHeading).toBeInTheDocument();
    expect(screen.getByTestId('settings-location')).toHaveTextContent('/settings/general');
    expect(appearanceTab).toHaveAttribute('title', 'Appearance');
    expect(generalTab).toHaveAttribute('title', 'General');
    expect(screen.getByRole('switch', { name: /Hide completed tasks/ })).toBeInTheDocument();
    expect(screen.getByText('It affects Daily, Inbox, and Collections.')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /Show notes/ })).toBeInTheDocument();
    expect(screen.getByText('Show notes in Daily, Inbox, and Collections')).toBeInTheDocument();
    expect(generalHeading.parentElement?.querySelector('p')).not.toBeInTheDocument();
    expect(languageHeading.parentElement?.querySelector('p')).not.toBeInTheDocument();
  });

  it('switches panels and URLs with keyboard tab navigation', async () => {
    renderPage('/settings/general');

    const [generalTab] = await screen.findAllByRole('tab', { name: 'General' });
    const [appearanceTab] = await screen.findAllByRole('tab', { name: 'Appearance' });

    generalTab.focus();
    fireEvent.keyDown(generalTab, { key: 'ArrowRight' });

    await waitFor(() => expect(appearanceTab).toHaveAttribute('aria-selected', 'true'));
    const appearanceHeading = screen.getByRole('heading', { name: 'Appearance' });

    expect(appearanceHeading).toBeInTheDocument();
    expect(screen.getByTestId('settings-location')).toHaveTextContent('/settings/appearance');
    expect(appearanceTab).toHaveFocus();
    expect(generalTab).toHaveAttribute('aria-selected', 'false');
    expect(appearanceHeading.parentElement?.querySelector('p')).not.toBeInTheDocument();
  });

  it('redirects the legacy behavior route to General', async () => {
    renderPage('/settings/behavior');

    await screen.findByText('Hide completed tasks');
    await waitFor(() => expect(screen.getByTestId('settings-location')).toHaveTextContent('/settings/general'));
    expect(screen.getByRole('heading', { name: 'General' })).toBeInTheDocument();
  });

  it('filters time zones, saves a selected zone, and updates week start', async () => {
    renderPage();

    const timeZoneInput = await screen.findByLabelText('Time zone');
    expect(timeZoneInput).toHaveValue('Europe/London');

    fireEvent.focus(timeZoneInput);
    fireEvent.change(timeZoneInput, { target: { value: 'America' } });

    const listbox = await screen.findByRole('listbox', { name: 'Time zone' });
    const optionLabels = Array.from(listbox.querySelectorAll('[role="option"]')).map(
      (option) => option.textContent,
    );
    expect(optionLabels).toContain('America/New_York');
    expect(optionLabels).toContain('America/Los_Angeles');
    expect(optionLabels).not.toContain('Europe/London');

    fireEvent.click(screen.getByRole('option', { name: 'America/New_York' }));

    await waitFor(() =>
      expect(mockUpdatePreferences).toHaveBeenCalledWith({ timeZone: 'America/New_York' }),
    );

    const monday = screen.getByRole('radio', { name: 'Monday' });
    fireEvent.click(monday);

    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledWith({ weekStart: 'monday' }));
    expect(monday).toBeChecked();
  });

  it('shows a message when no time zones match the search, and reverts an unmatched draft on blur', async () => {
    renderPage();

    const timeZoneInput = await screen.findByLabelText('Time zone');
    fireEvent.focus(timeZoneInput);
    fireEvent.change(timeZoneInput, { target: { value: 'Nowhere' } });

    expect(await screen.findByText('No time zones match your search.')).toBeInTheDocument();

    fireEvent.blur(timeZoneInput);

    await waitFor(() => expect(timeZoneInput).toHaveValue('Europe/London'));
  });

  it('persists the selected application language through preferences', async () => {
    renderPage();

    const portuguese = await screen.findByRole('radio', { name: 'Português (Brasil)' });
    fireEvent.click(portuguese);

    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledWith({ locale: 'pt-BR' }));
    expect(portuguese).toBeChecked();
  });

  it('keeps appearance controls working and rolls back failed optimistic updates', async () => {
    mockUpdatePreferences.mockImplementationOnce(async (patch) => ({ ...basePreferences, ...patch }));
    renderPage('/settings/appearance');

    await screen.findByText('Typography');
    const playpen = screen.getByRole('radio', { name: 'Playpen Sans' });
    fireEvent.click(playpen);

    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledWith({ font: 'playpen' }));
    expect(mockEnsureFontLoaded).toHaveBeenCalledWith('playpen');

    mockUpdatePreferences.mockRejectedValueOnce(new Error('nope'));

    const whiteBackground = screen.getByRole('radio', { name: 'White' });
    const beigeBackground = screen.getByRole('radio', { name: 'Beige' });
    fireEvent.click(whiteBackground);

    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledWith({ background: 'white' }));
    await waitFor(() => expect(whiteBackground).toHaveAttribute('aria-checked', 'false'));
    expect(beigeBackground).toHaveAttribute('aria-checked', 'true');
  });

  it('offers dark and automatic themes and saves the choice', async () => {
    mockUpdatePreferences.mockImplementation(async (patch) => ({ ...basePreferences, ...patch }));
    renderPage('/settings/appearance');

    const themeGroup = await screen.findByRole('radiogroup', { name: 'Theme' });
    const options = within(themeGroup).getAllByRole('radio').map((radio) => radio.textContent);
    expect(options).toEqual(['Beige', 'White', 'Dark', 'Nord Light', 'Nord Dark', 'Automatic']);

    const dark = within(themeGroup).getByRole('radio', { name: 'Dark' });
    fireEvent.click(dark);
    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledWith({ background: 'dark' }));
    await waitFor(() => expect(dark).toHaveAttribute('aria-checked', 'true'));

    fireEvent.click(within(themeGroup).getByRole('radio', { name: 'Automatic' }));
    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledWith({ background: 'system' }));
  });

  it.each([['Nord Light', 'nord-light'], ['Nord Dark', 'nord-dark']])('saves %s and rolls back a failed change', async (label, background) => {
    renderPage('/settings/appearance');
    const option = await screen.findByRole('radio', { name: label });
    fireEvent.click(option);
    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledWith({ background }));
    await waitFor(() => expect(option).toHaveAttribute('aria-checked', 'true'));

    mockUpdatePreferences.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('radio', { name: 'White' }));
    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledWith({ background: 'white' }));
    await waitFor(() => expect(option).toHaveAttribute('aria-checked', 'true'));
  });

  it('saves behavior toggles and rolls back failed optimistic updates', async () => {
    mockUpdatePreferences.mockImplementationOnce(async (patch) => ({ ...basePreferences, ...patch }));
    renderPage('/settings/general');

    const hideCompleted = await screen.findByRole('switch', { name: /Hide completed tasks/ });
    fireEvent.click(hideCompleted);

    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledWith({ hideCompletedTasks: true }));
    await waitFor(() => expect(hideCompleted).toHaveAttribute('aria-checked', 'true'));

    mockUpdatePreferences.mockRejectedValueOnce(new Error('nope'));

    const showNotes = screen.getByRole('switch', { name: /Show notes/ });
    fireEvent.click(showNotes);

    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledWith({ showNotes: false }));
    await waitFor(() => expect(showNotes).toHaveAttribute('aria-checked', 'true'));
    expect(hideCompleted).toHaveAttribute('aria-checked', 'true');
  });
});
