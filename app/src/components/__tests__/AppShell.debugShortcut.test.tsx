import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDebugStore } from '../../stores/debugStore';
import { createTestQueryClient, renderWithProviders } from '../../test/render';

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  fetchCollections: async () => [],
  fetchPreferences: async () => ({}),
}));
vi.mock('../nav/TopBar', () => ({ TopBar: () => <input aria-label="field" /> }));
vi.mock('../detail/TaskDetailHost', () => ({ TaskDetailHost: () => null }));
vi.mock('../SearchOverlay', () => ({ SearchOverlay: () => null }));
vi.mock('../../hooks/useSync', () => ({ useSync: () => {} }));
vi.mock('../../hooks/useVersionCheck', () => ({ useVersionCheck: () => false }));

const { AppShell } = await import('../AppShell');

const type = (text: string) => {
  for (const key of text) fireEvent.keyDown(document.activeElement ?? window, { key });
};

describe('AppShell debug shortcut', () => {
  beforeEach(() => {
    useDebugStore.setState({ enabled: false });
  });

  it('toggles debug mode on wasd, except while typing in a field', async () => {
    renderWithProviders(<AppShell />, createTestQueryClient());

    const field = await screen.findByRole('textbox', { name: 'field' });
    field.focus();
    type('wasd');
    expect(useDebugStore.getState().enabled).toBe(false);

    field.blur();
    type('wasd');
    expect(useDebugStore.getState().enabled).toBe(true);
  });
});
