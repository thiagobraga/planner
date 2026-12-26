import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StyleguidePage } from '../StyleguidePage';
import { ThemePalettes } from '../../components/styleguide/ThemePalettes';
import { MemoryRouter } from 'react-router';
import { fetchPreferences } from '../../api/client';
import type { Preferences } from '../../types/api';

const mockFetchPreferences = vi.mocked(fetchPreferences);

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchPreferences: vi.fn(),
}));

const basePreferences: Preferences = {
  userId: 'user-1',
  locale: 'en',
  timeZone: 'UTC',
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

beforeEach(() => {
  mockFetchPreferences.mockReset();
  mockFetchPreferences.mockResolvedValue(basePreferences);
});

afterEach(() => {
  delete document.documentElement.dataset.theme;
});

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter><StyleguidePage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('StyleguidePage', () => {
  it('renders every section and its specimens', async () => {
    renderPage();

    expect(await screen.findByText('Colors')).toBeInTheDocument();
    for (const section of [
      'Buttons', 'Button Group', 'Forms', 'Chips & Tags', 'Navigation', 'Page toolbar', 'Task Rows', 'Calendar & Monthly',
      'Month Selector', 'Habit', 'Calendar', 'Essential Tokens', 'Indicators', 'Context Menu',
    ]) {
      expect(screen.getByText(section)).toBeInTheDocument();
    }
    for (const specimen of [
      'Checkbox', 'Radio', 'Toggle', 'Right-click me', 'New version available',
      "Offline. Changes sync automatically when you're back online.",
    ]) {
      expect(screen.getByText(specimen)).toBeInTheDocument();
    }
  });

  it('shows every theme and shade without switching the saved theme', () => {
    document.documentElement.dataset.theme = 'nord-dark';
    render(<ThemePalettes />);

    for (const name of ['White', 'Beige', 'Dark', 'Nord Light', 'Nord Dark']) {
      const palette = screen.getByRole('region', { name: `${name} palette` });
      expect(within(palette).getAllByRole('list')).toHaveLength(6);
      expect(within(palette).getAllByRole('listitem')).toHaveLength(66);
      expect(within(palette).getByText('--color-ink')).toBeInTheDocument();
      expect(within(palette).getAllByText(/^#[\da-f]{6}$/i)).toHaveLength(66);
    }
    expect(document.documentElement).toHaveAttribute('data-theme', 'nord-dark');
  });
});
