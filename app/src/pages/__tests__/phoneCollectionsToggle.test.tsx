import type { ReactElement } from 'react';
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchPreferences } from '../../api/client';
import { CollectionLoadState, CollectionNotFound } from '../../components/collections/CollectionViewState';
import { preferences, setViewportWidth } from '../../test/collectionsShell';
import { createTestQueryClient, queriesSettled, renderWithProviders } from '../../test/render';
import { AdminComparePage } from '../admin/AdminComparePage';
import { AdminDashboardPage } from '../admin/AdminDashboardPage';
import { AdminUsersPage } from '../admin/AdminUsersPage';
import { ChangelogPage } from '../ChangelogPage';
import { HelpPage } from '../HelpPage';
import { SettingsPage } from '../SettingsPage';
import { StyleguidePage } from '../StyleguidePage';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', displayName: 'Alex', email: 'alex@example.com', role: 'admin' }, logout: vi.fn() }),
}));
vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchPreferences: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(fetchPreferences).mockResolvedValue(preferences);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })));
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Hundreds of swatches that say nothing about the header, and slow enough to time out.
vi.mock('../../components/styleguide/ThemePalettes', () => ({ ThemePalettes: () => null }));

const screens: Array<[string, ReactElement]> = [
  ['Help', <HelpPage />],
  ['Settings', <SettingsPage />],
  ['Styleguide', <StyleguidePage />],
  ['Changelog', <ChangelogPage markdown="" />],
  ['Admin dashboard', <AdminDashboardPage />],
  ['Admin users', <AdminUsersPage />],
  ['Admin compare', <AdminComparePage />],
  ['A missing collection', <CollectionNotFound />],
  ['A collection that failed to load', <CollectionLoadState failed onRetry={() => {}} />],
];

describe('collections toggle in page headers', () => {
  it.each(screens)('%s shows one on phones only', async (_name, element) => {
    setViewportWidth(390);
    const client = createTestQueryClient();
    const phone = renderWithProviders(element, client);
    await queriesSettled(client);
    expect(screen.getAllByRole('button', { name: 'Collections sidebar' })).toHaveLength(1);
    phone.unmount();

    setViewportWidth(1280);
    renderWithProviders(element, client);
    await queriesSettled(client);
    expect(screen.queryByRole('button', { name: 'Collections sidebar' })).toBeNull();
  });
});
