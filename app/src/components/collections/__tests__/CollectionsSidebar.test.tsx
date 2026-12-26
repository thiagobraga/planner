import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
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
import { useCollectionsSidebarStore } from '../../../stores/collectionsSidebarStore';
import { useTaskDetailStore } from '../../../stores/taskDetailStore';
import { useTaskSelectionStore } from '../../../stores/taskSelectionStore';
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
  act(() => useCollectionsSidebarStore.getState().setPinned(false));
  act(() => useCollectionsSidebarStore.getState().close());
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

  it('keeps the name field when a text selection ends outside', async () => {
    renderShell('/daily');
    const sidebar = await openSidebar();
    startRename(sidebar, 'Home', 'House');
    fireEvent.pointerDown(nameField());
    fireEvent.click(document.body);
    expect(nameField()).toHaveValue('House');
    expect(apiUpdateCollection).not.toHaveBeenCalled();

    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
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

const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });

describe('collections sidebar and the Collections page', () => {
  it('opens a collection from another screen and goes away', async () => {
    const { router } = renderShell('/daily');
    const sidebar = await openSidebar();
    fireEvent.click(within(sidebar).getByRole('link', { name: 'Home' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
    expect(router.state.location.pathname).toBe(`/collection/${HOME_ID}`);
    expect(querySidebar()).toBeNull();
  });

  it('closes when the open collection is picked again', async () => {
    const { router } = renderShell(`/collection/${WORK_ID}`);
    const sidebar = await openSidebar();
    const current = within(sidebar).getByRole('link', { name: 'Work' });
    expect(current).toHaveAttribute('aria-current', 'page');
    fireEvent.click(current);
    expect(querySidebar()).toBeNull();
    expect(router.state.location.pathname).toBe(`/collection/${WORK_ID}`);
  });

  it('closes and saves a rename in progress when the browser goes back', async () => {
    const { router } = renderShell('/daily', `/collection/${WORK_ID}`);
    const sidebar = await openSidebar();
    startRename(sidebar, 'Home', 'House');
    await act(() => router.navigate(-1));
    expect(await screen.findByRole('heading', { name: 'Daily' })).toBeVisible();
    expect(querySidebar()).toBeNull();
    expect(apiUpdateCollection).toHaveBeenCalledExactlyOnceWith(HOME_ID, { name: 'House' });
  });

  it.each([
    ['rename', (sidebar: HTMLElement) => startRename(sidebar, 'Home', 'House'), apiUpdateCollection, [HOME_ID, { name: 'House' }]],
    ['new collection', (sidebar: HTMLElement) => {
      fireEvent.click(within(sidebar).getByRole('button', { name: 'Add collection' }));
      fireEvent.change(nameField(), { target: { value: 'Garden' } });
    }, apiCreateCollection, [expect.objectContaining({ name: 'Garden' })]],
    ['new sub-collection', (sidebar: HTMLElement) => {
      chooseRowAction(sidebar, 'Home', 'Add sub-collection');
      fireEvent.change(nameField(), { target: { value: 'Garden' } });
    }, apiCreateCollection, [expect.objectContaining({ name: 'Garden', parentId: HOME_ID })]],
  ])('saves a %s in progress when the user leaves for a page without the sidebar', async (_name, type, request, sent) => {
    const { router } = renderShell('/privacy', '/daily');
    type(await openSidebar());
    await act(() => router.navigate(-1));
    expect(await screen.findByRole('heading', { name: 'Privacy' })).toBeVisible();
    expect(request).toHaveBeenCalledExactlyOnceWith(...sent);
  });

  it('offers split only on the Collections page', async () => {
    renderShell('/daily');
    const sidebar = await openSidebar();
    fireEvent.contextMenu(within(sidebar).getByRole('link', { name: 'Design' }), { clientX: 100, clientY: 100 });

    expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Split/ })).toBeNull();
  });

  it('shows no tree until the sidebar opens', async () => {
    renderShell('/collections');
    expect(await screen.findByRole('heading', { level: 1, name: 'Collections' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Work' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open collections' }));
    const sidebar = screen.getByRole('region', { name: 'Collection tree' });
    expect(await within(sidebar).findByRole('link', { name: 'Work' })).toBeVisible();
    expect(sidebar).toHaveFocus();
  });

  it('opens with the name field ready from New collection', async () => {
    renderShell('/collections');
    fireEvent.click(await screen.findByRole('button', { name: 'New collection' }));
    expect(nameField()).toHaveFocus();
    fireEvent.change(nameField(), { target: { value: 'Garden' } });
    fireEvent.keyDown(nameField(), { key: 'Enter' });
    expect(apiCreateCollection).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: 'Garden' }));
    expect(querySidebar()).toBeInTheDocument();
  });

  it('splits the open collection and goes away', async () => {
    const { router } = renderShell(`/collection/${WORK_ID}`);
    await shellSettled();
    const details = screen.getByRole('region', { name: 'Collection details' });
    chooseRowAction(await openSidebar(), 'Home', 'Split horizontally');

    expect(querySidebar()).toBeNull();
    expect(details).toHaveAttribute('data-split', 'horizontal');
    expect(await within(details).findByRole('heading', { name: 'Home' })).toBeVisible();
    expect(within(details).getByRole('heading', { name: 'Work' })).toBeVisible();
    expect(router.state.location.pathname).toBe(`/collection/${WORK_ID}`);
  });

  it('returns to the landing when the open collection is deleted', async () => {
    const { router } = renderShell(`/collection/${WORK_ID}`);
    const sidebar = await openSidebar();
    chooseRowAction(sidebar, 'Work', 'Delete');
    const confirm = screen.getByRole('dialog', { name: 'Delete Collection' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { name: 'Select a collection' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/collections');
    await waitFor(() => expect(querySidebar()).toBeNull());
  });
});

describe('pinned collections sidebar', () => {
  const pinButton = () => screen.getByRole('button', { name: 'Always show collections' });

  async function openPinned(...history: string[]) {
    act(() => useCollectionsSidebarStore.getState().setPinned(true));
    const view = renderShell(...history);
    await shellSettled();
    const sidebar = await screen.findByRole('region', { name: 'Collection tree' });
    await within(sidebar).findByRole('link', { name: 'Work' });
    return { ...view, sidebar };
  }

  it('stays through picks, outside clicks, Esc and route changes once pinned', async () => {
    const { router } = renderShell('/daily');
    const sidebar = await openSidebar();
    expect(pinButton()).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(pinButton());
    expect(pinButton()).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Outside' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(within(sidebar).getByRole('link', { name: 'Work' }));
    await screen.findByRole('heading', { level: 1, name: 'Work' });
    await act(() => router.navigate('/daily'));
    await screen.findByRole('heading', { level: 1, name: 'Daily' });
    expect(querySidebar()).toBeInTheDocument();
    expect(await findToggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows on arrival without taking focus, also after a route change', async () => {
    const { router } = await openPinned('/daily');
    expect(document.body).toHaveFocus();
    await act(() => router.navigate('/collections'));
    await screen.findByText('Select a collection');
    expect(document.body).toHaveFocus();
  });

  it('keeps the keyboard inside after a rename started there', async () => {
    const { sidebar } = await openPinned('/daily');
    act(() => within(sidebar).getByRole('link', { name: 'Home' }).focus());
    startRename(sidebar, 'Home', 'House');
    act(() => nameField().focus());
    fireEvent.keyDown(nameField(), { key: 'Enter' });
    await waitFor(() => expect(sidebar).toHaveFocus());
  });

  it('leaves Esc to task details', async () => {
    await openPinned('/daily');
    act(() => useTaskDetailStore.setState({ taskId: 'task-1' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useTaskDetailStore.getState().taskId).toBeNull();
    expect(querySidebar()).toBeInTheDocument();
  });

  it('goes away from the toggle and opens unpinned next time', async () => {
    await openPinned('/daily');
    fireEvent.click(await findToggle());
    expect(querySidebar()).toBeNull();
    fireEvent.click(await findToggle());
    expect(pinButton()).toHaveAttribute('aria-pressed', 'false');
  });

  it('closes on the next outside click after being unpinned', async () => {
    await openPinned('/daily');
    fireEvent.click(pinButton());
    expect(querySidebar()).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Outside' }));
    expect(querySidebar()).toBeNull();
  });

  it('starts a new collection from the landing, which no longer offers to open the tree', async () => {
    await openPinned('/collections');
    expect(screen.queryByRole('button', { name: 'Open collections' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'New collection' }));
    expect(nameField()).toHaveFocus();
  });

  it('is an ordinary closed drawer on phones, with no pin', async () => {
    act(() => useCollectionsSidebarStore.getState().setPinned(true));
    setViewportWidth(390);
    renderShell('/daily');
    await shellSettled();
    expect(querySidebar()).toBeNull();
    await openSidebar('dialog');
    expect(screen.queryByRole('button', { name: 'Always show collections' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(querySidebar()).toBeNull();
  });
});

describe('collections sidebar keyboard', () => {
  it('opens and closes with g c', async () => {
    renderShell('/daily');
    await findToggle();
    press('g');
    press('c');
    expect(screen.getByRole('region', { name: 'Collection tree' })).toHaveFocus();
    press('g');
    press('c');
    expect(querySidebar()).toBeNull();
  });

  it('opens again with g c after Esc put focus on the button', async () => {
    renderShell('/daily');
    await openSidebar();
    press('Escape');
    expect(await findToggle()).toHaveFocus();
    press('g');
    press('c');
    expect(screen.getByRole('region', { name: 'Collection tree' })).toHaveFocus();
  });

  it('lists g c with the other shortcuts', async () => {
    renderShell('/daily');
    await findToggle();
    press('?');
    const row = within(screen.getByRole('dialog', { name: 'Keyboard Shortcuts' })).getByRole('row', { name: /Open or close collections/ });
    expect(row).toHaveTextContent(/g.*c/);
  });

  it('closes on Esc before task details and the selection, and returns focus to the button', async () => {
    renderShell('/daily');
    await openSidebar();
    const closeDetails = vi.fn();
    act(() => {
      useTaskDetailStore.setState({ taskId: 'task-1', navigator: { open: vi.fn(), openPage: vi.fn(), close: closeDetails } });
      useTaskSelectionStore.getState().selectTask('task-1', false);
    });

    press('Escape');
    expect(querySidebar()).toBeNull();
    expect(await findToggle()).toHaveFocus();
    expect(closeDetails).not.toHaveBeenCalled();
    expect(useTaskSelectionStore.getState().selectedTaskIds.size).toBe(1);

    press('Escape');
    expect(closeDetails).toHaveBeenCalledOnce();
    expect(useTaskSelectionStore.getState().selectedTaskIds.size).toBe(0);
    act(() => useTaskDetailStore.setState({ taskId: null, origin: null }));
  });

  it('closes a menu, a color picker and a confirmation first', async () => {
    renderShell('/daily');
    const sidebar = await openSidebar();

    fireEvent.contextMenu(within(sidebar).getByRole('link', { name: 'Home' }), { clientX: 100, clientY: 100 });
    press('Escape');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(sidebar).toHaveFocus();

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Change color for Home' }));
    press('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sidebar).toHaveFocus();

    chooseRowAction(sidebar, 'Home', 'Delete');
    press('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sidebar).toHaveFocus();

    press('Escape');
    expect(sidebar).not.toBeInTheDocument();
    expect(apiDeleteCollection).not.toHaveBeenCalled();
  });

  it('drops a name being typed first', async () => {
    renderShell('/daily');
    const sidebar = await openSidebar();

    startRename(sidebar, 'Home', 'House');
    press('Escape');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(sidebar).toHaveFocus();

    chooseRowAction(sidebar, 'Home', 'Add sub-collection');
    press('Escape');
    expect(screen.queryByRole('textbox')).toBeNull();

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Add collection' }));
    press('Escape');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(sidebar).toBeInTheDocument();

    press('Escape');
    expect(sidebar).not.toBeInTheDocument();
    expect(apiUpdateCollection).not.toHaveBeenCalled();
    expect(apiCreateCollection).not.toHaveBeenCalled();
  });
});

describe('collections drawer on phones', () => {
  beforeEach(() => setViewportWidth(390));

  it('opens as a modal from the page header, with one toggle on screen', async () => {
    renderShell('/daily');
    const drawer = await openSidebar('dialog');
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    expect(drawer).toHaveFocus();
    const toggle = await findToggle();
    expect(toggle.closest('header')).toContainElement(screen.getByRole('heading', { level: 1, name: 'Daily' }));
  });

  it('opens from a collection and goes away on a pick', async () => {
    renderShell(`/collection/${WORK_ID}`);
    const drawer = await openSidebar('dialog');
    fireEvent.click(within(drawer).getByRole('link', { name: 'Home' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
    expect(querySidebar()).toBeNull();
  });

  it('returns focus to the toggle from the close button and from Esc', async () => {
    renderShell('/daily');
    const drawer = await openSidebar('dialog');
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    expect(querySidebar()).toBeNull();
    expect(await findToggle()).toHaveFocus();

    await openSidebar('dialog');
    press('Escape');
    expect(querySidebar()).toBeNull();
    expect(await findToggle()).toHaveFocus();
  });

  it('closes from the area outside the drawer', async () => {
    renderShell('/daily');
    const drawer = await openSidebar('dialog');
    fireEvent.click(drawer.previousElementSibling!);
    expect(querySidebar()).toBeNull();
  });

  it('keeps Tab inside', async () => {
    renderShell('/daily');
    const drawer = await openSidebar('dialog');
    const first = within(drawer).getByRole('button', { name: 'Add collection' });
    const last = within(drawer).getByRole('button', { name: 'Actions for Home' });

    last.focus();
    press('Tab');
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
    drawer.focus();
    fireEvent.keyDown(drawer, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('puts the page out of reach while it is open, and itself behind the delete dialog', async () => {
    renderShell('/daily');
    const drawer = await openSidebar('dialog');
    const main = screen.getByRole('main');
    const bar = screen.getByRole('navigation', { name: 'Main navigation' }).closest('header');
    expect(main).toHaveAttribute('inert');
    expect(bar).toHaveAttribute('inert');
    expect(drawer).not.toHaveAttribute('inert');

    chooseRowAction(drawer, 'Home', 'Delete');
    expect(drawer).toHaveAttribute('inert');
    press('Escape');
    expect(drawer).not.toHaveAttribute('inert');
    expect(drawer).toHaveFocus();

    press('Escape');
    expect(main).not.toHaveAttribute('inert');
    expect(bar).not.toHaveAttribute('inert');
  });

  it('offers no split', async () => {
    renderShell('/daily');
    const drawer = await openSidebar('dialog');
    fireEvent.contextMenu(within(drawer).getByRole('link', { name: 'Home' }), { clientX: 100, clientY: 100 });
    expect(screen.queryByRole('menuitem', { name: /Split/ })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeVisible();
  });
});
