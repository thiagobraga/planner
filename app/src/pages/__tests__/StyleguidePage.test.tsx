import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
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

vi.mock('../../components/styleguide/ThemePalettes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../components/styleguide/ThemePalettes')>();
  return { ...actual, ThemePalettes: vi.fn(actual.ThemePalettes) };
});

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
    vi.mocked(ThemePalettes).mockImplementationOnce(() => <></>);
    renderPage();

    expect(await screen.findByText('Colors')).toBeInTheDocument();
    const expected = [
      'Buttons', 'Button Group', 'Forms', 'Chips & Tags', 'Navigation', 'Page toolbar', 'Task Rows', 'Calendar & Monthly',
      'Month Selector', 'Habit', 'Calendar', 'Essential Tokens', 'Indicators', 'Context Menu',
      'Checkbox', 'Radio', 'Toggle', 'Right-click me', 'New version available',
      "Offline. Changes sync automatically when you're back online.",
    ];
    const shown = new Set(screen.getAllByText((text) => expected.includes(text)).map((el) => el.textContent?.trim()));
    expect(expected.filter((text) => !shown.has(text))).toEqual([]);
  });

  it('shows every theme and shade without switching the saved theme', () => {
    document.documentElement.dataset.theme = 'nord-dark';
    const { container } = render(<ThemePalettes />);

    for (const name of ['White', 'Beige', 'Dark', 'Nord Light', 'Nord Dark']) {
      const palette = container.querySelector<HTMLElement>(`section[aria-label="${name} palette"]`)!;
      expect(palette.querySelectorAll('ul')).toHaveLength(6);
      expect(palette.querySelectorAll('li')).toHaveLength(66);
      expect(palette.textContent).toContain('--color-ink');
      expect(palette.textContent!.match(/#[\da-f]{6}/gi)).toHaveLength(66);
    }
    expect(document.documentElement).toHaveAttribute('data-theme', 'nord-dark');
  });
});
