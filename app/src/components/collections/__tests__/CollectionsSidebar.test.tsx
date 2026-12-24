import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiAddSavedColor,
  apiCreateCollection,
  apiDeleteCollection,
  apiUpdateCollection,
  fetchCollections,
  fetchCollectionView,
  fetchPreferences,
  fetchSavedColors,
} from '../../../api/client';
import {
  chooseRowAction,
  collections,
  emptyView,
  findToggle,
  HOME_ID,
  openSidebar,
  preferences,
  querySidebar,
  renderShell,
  setViewportWidth,
  shellSettled,
  WORK_ID,
} from '../../../test/collectionsShell';

vi.mock('../../../hooks/useSync', () => ({ useSync: vi.fn() }));
vi.mock('../../../hooks/useVersionCheck', () => ({ useVersionCheck: () => false }));
vi.mock('../../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/client')>()),
  fetchCollections: vi.fn(),
  fetchCollectionView: vi.fn(),
  fetchPreferences: vi.fn(),
  fetchSavedColors: vi.fn(),
  apiAddSavedColor: vi.fn(),
  apiUpdateCollection: vi.fn(),
  apiCreateCollection: vi.fn(),
  apiDeleteCollection: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setViewportWidth(1280);
  vi.mocked(fetchCollections).mockResolvedValue(collections);
  vi.mocked(fetchPreferences).mockResolvedValue(preferences);
  vi.mocked(fetchCollectionView).mockImplementation(async (id) => emptyView(id));
  vi.mocked(fetchSavedColors).mockResolvedValue([]);
  vi.mocked(apiAddSavedColor).mockResolvedValue([]);
  vi.mocked(apiCreateCollection).mockResolvedValue(collections[2]);
  vi.mocked(apiDeleteCollection).mockResolvedValue(undefined);
  vi.mocked(apiUpdateCollection).mockImplementation(async (id, patch) => ({
    ...collections.find((item) => item.id === id)!,
    ...patch,
  }));
});

afterEach(async () => {
  await shellSettled();
  vi.restoreAllMocks();
});

const nameField = () => screen.getByRole('textbox', { name: 'Collection name…' });

function startRename(sidebar: HTMLElement, name: string, draft: string) {
  chooseRowAction(sidebar, name, 'Rename');
  fireEvent.change(nameField(), { target: { value: draft } });
}

describe('collections sidebar', () => {
  it('starts closed, opens from the top bar with focus inside, and closes from the same button', async () => {
    renderShell('/daily');
    const toggle = await findToggle();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).not.toHaveAttribute('aria-controls');
    expect(querySidebar()).toBeNull();

    const sidebar = await openSidebar();
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute('aria-controls', sidebar.id);
    expect(sidebar).toHaveFocus();

    fireEvent.click(toggle);
    expect(querySidebar()).toBeNull();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('stays open when a collection is opened in a new tab', async () => {
    renderShell('/daily');
    const sidebar = await openSidebar();
    fireEvent.click(within(sidebar).getByRole('link', { name: 'Home' }), { ctrlKey: true });
    expect(sidebar).toBeInTheDocument();
  });

  it('closes on an outside click, even on a control that stops the click', async () => {
    renderShell('/daily');
    await openSidebar();
    fireEvent.click(screen.getByRole('button', { name: 'Outside' }));
    expect(querySidebar()).toBeNull();
  });

  it('saves a rename in progress on an outside click', async () => {
    renderShell('/daily');
    const sidebar = await openSidebar();
    startRename(sidebar, 'Home', 'House');
    fireEvent.click(screen.getByRole('button', { name: 'Outside' }));
    expect(querySidebar()).toBeNull();
    expect(apiUpdateCollection).toHaveBeenCalledExactlyOnceWith(HOME_ID, { name: 'House' });
  });

  it('saves the rename when another collection is picked', async () => {
    renderShell('/daily');
    const sidebar = await openSidebar();
    startRename(sidebar, 'Home', 'House');
    fireEvent.blur(nameField(), { relatedTarget: within(sidebar).getByRole('link', { name: 'Work' }) });
    expect(apiUpdateCollection).toHaveBeenCalledExactlyOnceWith(HOME_ID, { name: 'House' });
    await waitFor(() => expect(fetchCollections).toHaveBeenCalledTimes(2));
  });

  it('stays open while collapsing and recoloring', async () => {
    renderShell('/daily');
    const sidebar = await openSidebar();

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Collapse Work' }));
    expect(within(sidebar).getByText('Design')).not.toBeVisible();

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Change color for Home' }));
    const color = within(await screen.findByRole('dialog', { name: 'Change color' })).getByLabelText('Color value');
    fireEvent.click(color);
    fireEvent.change(color, { target: { value: '#c9483b' } });
    fireEvent.keyDown(color, { key: 'Enter' });
    await waitFor(() => expect(apiUpdateCollection).toHaveBeenCalledWith(HOME_ID, { color: '#c9483b' }));
    expect(sidebar).toBeInTheDocument();
  });

  it('stays open while renaming and adding', async () => {
    renderShell('/daily');
    const sidebar = await openSidebar();
    startRename(sidebar, 'Home', 'House');
    fireEvent.keyDown(nameField(), { key: 'Enter' });
    await waitFor(() => expect(apiUpdateCollection).toHaveBeenCalledWith(HOME_ID, { name: 'House' }));

    chooseRowAction(sidebar, 'Work', 'Add sub-collection');
    fireEvent.change(nameField(), { target: { value: 'Research' } });
    fireEvent.keyDown(nameField(), { key: 'Enter' });
    await waitFor(() => expect(apiCreateCollection).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Research', parentId: WORK_ID }),
    ));

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Add collection' }));
    fireEvent.change(nameField(), { target: { value: 'Garden' } });
    fireEvent.keyDown(nameField(), { key: 'Enter' });
    await waitFor(() => expect(apiCreateCollection).toHaveBeenCalledWith(expect.objectContaining({ name: 'Garden' })));

    expect(sidebar).toBeInTheDocument();
  });

  it('stays open through a delete and its confirmation', async () => {
    const { router } = renderShell('/daily');
    const sidebar = await openSidebar();
    chooseRowAction(sidebar, 'Home', 'Delete');
    const confirm = await screen.findByRole('dialog', { name: 'Delete Collection' });
    vi.mocked(fetchCollections).mockResolvedValue(collections.filter((item) => item.id !== HOME_ID));
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(within(sidebar).queryByRole('link', { name: 'Home' })).toBeNull());
    expect(apiDeleteCollection).toHaveBeenCalledWith(HOME_ID);
    expect(sidebar).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/daily');
  });
});
