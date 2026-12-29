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
  DESIGN_ID,
  emptyView,
  findCollectionsTab,
  findSidebar,
  findToggle,
  HOME_ID,
  openDrawer,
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
  act(() => useCollectionsSidebarStore.setState({ isExpanded: true, isDrawerOpen: false, addRootOnOpen: false }));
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

const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });

const pressToggleShortcut = () => {
  press('g');
  press('c');
};

describe('collections sidebar on desktop', () => {
  it('is there on arrival, expanded and without taking focus', async () => {
    renderShell('/daily');
    const sidebar = await findSidebar();
    const toggle = await findToggle();
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute('aria-controls', sidebar.id);
    expect(within(sidebar).getByRole('heading', { name: 'Collections' })).toBeVisible();
    expect(document.body).toHaveFocus();
  });

  it('collapses and expands from the same button, which keeps focus', async () => {
    renderShell('/daily');
    const sidebar = await findSidebar();
    const toggle = await findToggle();
    toggle.focus();

    fireEvent.click(toggle);
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(sidebar).queryByRole('heading', { name: 'Collections' })).toBeNull();
    expect(within(sidebar).queryByRole('button', { name: 'Add collection' })).toBeNull();

    fireEvent.click(toggle);
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(sidebar).getByRole('button', { name: 'Add collection' })).toBeVisible();
  });

  it('stays through picks, outside clicks, Esc and route changes', async () => {
    const { router } = renderShell('/daily');
    const sidebar = await findSidebar();

    fireEvent.click(screen.getByRole('button', { name: 'Outside' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(within(sidebar).getByRole('link', { name: 'Home' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
    expect(router.state.location.pathname).toBe(`/collection/${HOME_ID}`);
    fireEvent.click(within(sidebar).getByRole('link', { name: 'Home' }));
    await act(() => router.navigate('/daily'));
    await screen.findByRole('heading', { level: 1, name: 'Daily' });

    expect(sidebar).toBeInTheDocument();
    expect(await findToggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps single-key shortcuts working after a collection is picked with the pointer', async () => {
    renderShell('/daily');
    const link = within(await findSidebar()).getByRole('link', { name: 'Home' });
    link.focus();
    fireEvent.click(link, { detail: 1 });
    await screen.findByRole('heading', { level: 1, name: 'Home' });
    pressToggleShortcut();
    expect(await findToggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('leaves Esc to task details and the selection', async () => {
    renderShell('/daily');
    const sidebar = await findSidebar();
    const closeDetails = vi.fn();
    act(() => {
      useTaskDetailStore.setState({ taskId: 'task-1', navigator: { open: vi.fn(), openPage: vi.fn(), close: closeDetails } });
      useTaskSelectionStore.getState().selectTask('task-1', false);
    });
    press('Escape');
    expect(closeDetails).toHaveBeenCalledOnce();
    expect(useTaskSelectionStore.getState().selectedTaskIds.size).toBe(0);
    expect(sidebar).toBeInTheDocument();
    act(() => useTaskDetailStore.setState({ taskId: null, origin: null }));
  });

  it('keeps the keyboard inside after a rename started there', async () => {
    renderShell('/daily');
    const sidebar = await findSidebar();
    act(() => within(sidebar).getByRole('link', { name: 'Home' }).focus());
    startRename(sidebar, 'Home', 'House');
    act(() => nameField().focus());
    fireEvent.keyDown(nameField(), { key: 'Enter' });
    await waitFor(() => expect(sidebar).toHaveFocus());
  });

  it('saves the rename when another collection is picked', async () => {
    renderShell('/daily');
    const sidebar = await findSidebar();
    startRename(sidebar, 'Home', 'House');
    fireEvent.blur(nameField(), { relatedTarget: within(sidebar).getByRole('link', { name: 'Work' }) });
    expect(apiUpdateCollection).toHaveBeenCalledExactlyOnceWith(HOME_ID, { name: 'House' });
    await waitFor(() => expect(fetchCollections).toHaveBeenCalledTimes(2));
  });

  it('collapses branches and recolors', async () => {
    renderShell('/daily');
    const sidebar = await findSidebar();

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Collapse Work' }));
    expect(within(sidebar).getByText('Design')).not.toBeVisible();

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Change color for Home' }));
    const color = within(await screen.findByRole('dialog', { name: 'Change color' })).getByLabelText('Color value');
    fireEvent.change(color, { target: { value: '#c9483b' } });
    fireEvent.keyDown(color, { key: 'Enter' });
    await waitFor(() => expect(apiUpdateCollection).toHaveBeenCalledWith(HOME_ID, { color: '#c9483b' }));
  });

  it('renames and adds collections', async () => {
    renderShell('/daily');
    const sidebar = await findSidebar();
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
  });

  it('deletes a collection after a confirmation without leaving the screen', async () => {
    const { router } = renderShell('/daily');
    const sidebar = await findSidebar();
    chooseRowAction(sidebar, 'Home', 'Delete');
    const confirm = await screen.findByRole('dialog', { name: 'Delete Collection' });
    vi.mocked(fetchCollections).mockResolvedValue(collections.filter((item) => item.id !== HOME_ID));
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(within(sidebar).queryByRole('link', { name: 'Home' })).toBeNull());
    expect(apiDeleteCollection).toHaveBeenCalledWith(HOME_ID);
    expect(router.state.location.pathname).toBe('/daily');
  });

  it('closes a menu, a color picker and a confirmation on Esc and keeps focus inside', async () => {
    renderShell('/daily');
    const sidebar = await findSidebar();
    act(() => within(sidebar).getByRole('link', { name: 'Home' }).focus());

    fireEvent.contextMenu(within(sidebar).getByRole('link', { name: 'Home' }), { clientX: 100, clientY: 100 });
    press('Escape');
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Change color for Home' }));
    press('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();

    chooseRowAction(sidebar, 'Home', 'Delete');
    press('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sidebar).toContainElement(document.activeElement as HTMLElement);
    expect(apiDeleteCollection).not.toHaveBeenCalled();
  });

  it('drops a name being typed on Esc and leaves task details open', async () => {
    renderShell('/daily');
    const sidebar = await findSidebar();
    act(() => useTaskDetailStore.setState({ taskId: 'task-1' }));
    startRename(sidebar, 'Home', 'House');
    press('Escape');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(useTaskDetailStore.getState().taskId).toBe('task-1');
    expect(apiUpdateCollection).not.toHaveBeenCalled();
    act(() => useTaskDetailStore.setState({ taskId: null, origin: null }));
  });
});

describe('collapsed collections sidebar', () => {
  async function renderCollapsed(...history: string[]) {
    const view = renderShell(...history);
    const sidebar = await findSidebar();
    fireEvent.click(await findToggle());
    return { ...view, sidebar };
  }

  it('links the collections of open branches in tree order, and its carets open and close them', async () => {
    renderShell('/daily');
    const sidebar = await findSidebar();
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Collapse Work' }));
    fireEvent.click(await findToggle());
    const links = () => within(sidebar).getAllByRole('link')
      .map((link) => [link.getAttribute('aria-label'), link.title, link.getAttribute('href')]);
    const work = ['Work', 'Work', `/collection/${WORK_ID}`];
    const design = ['Design', 'Design', `/collection/${DESIGN_ID}`];
    const home = ['Home', 'Home', `/collection/${HOME_ID}`];

    expect(links()).toEqual([work, home]);
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Expand Work' }));
    expect(links()).toEqual([work, design, home]);
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Collapse Work' }));
    expect(links()).toEqual([work, home]);
    expect(within(sidebar).queryByRole('button', { name: /(Collapse|Expand) Home/ })).toBeNull();
  });

  it('opens a collection, marks it and stays collapsed', async () => {
    const { router, sidebar } = await renderCollapsed('/daily');
    fireEvent.click(within(sidebar).getByRole('link', { name: 'Home' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
    expect(router.state.location.pathname).toBe(`/collection/${HOME_ID}`);
    expect(within(sidebar).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(within(sidebar).getByRole('link', { name: 'Work' })).not.toHaveAttribute('aria-current');
    expect(await findToggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('expands with the name field ready from New collection, and only that once', async () => {
    await renderCollapsed('/collections');
    fireEvent.click(await screen.findByRole('button', { name: 'New collection' }));
    expect(await findToggle()).toHaveAttribute('aria-expanded', 'true');
    expect(nameField()).toHaveFocus();
    fireEvent.change(nameField(), { target: { value: 'Garden' } });
    fireEvent.keyDown(nameField(), { key: 'Enter' });
    expect(apiCreateCollection).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: 'Garden' }));

    fireEvent.click(await findToggle());
    fireEvent.click(await findToggle());
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('collections sidebar and the Collections page', () => {
  it('marks the open collection', async () => {
    renderShell(`/collection/${WORK_ID}`);
    const sidebar = await findSidebar();
    expect(within(sidebar).getByRole('link', { name: 'Work' })).toHaveAttribute('aria-current', 'page');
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
    type(await findSidebar());
    await act(() => router.navigate(-1));
    expect(await screen.findByRole('heading', { name: 'Privacy' })).toBeVisible();
    expect(request).toHaveBeenCalledExactlyOnceWith(...sent);
  });

  it('offers split only on the Collections page', async () => {
    renderShell('/daily');
    const sidebar = await findSidebar();
    fireEvent.contextMenu(within(sidebar).getByRole('link', { name: 'Design' }), { clientX: 100, clientY: 100 });

    expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Split/ })).toBeNull();
  });

  it('starts a new collection from the landing, which does not offer to open the tree', async () => {
    renderShell('/collections');
    await findSidebar();
    expect(screen.queryByRole('button', { name: 'Open collections' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'New collection' }));
    expect(nameField()).toHaveFocus();
  });

  it('splits the open collection', async () => {
    const { router } = renderShell(`/collection/${WORK_ID}`);
    const sidebar = await findSidebar();
    const details = screen.getByRole('region', { name: 'Collection details' });
    chooseRowAction(sidebar, 'Home', 'Split horizontally');

    expect(details).toHaveAttribute('data-split', 'horizontal');
    expect(await within(details).findByRole('heading', { name: 'Home' })).toBeVisible();
    expect(within(details).getByRole('heading', { name: 'Work' })).toBeVisible();
    expect(router.state.location.pathname).toBe(`/collection/${WORK_ID}`);
  });

  it('returns to the landing when the open collection is deleted', async () => {
    const { router } = renderShell(`/collection/${WORK_ID}`);
    chooseRowAction(await findSidebar(), 'Work', 'Delete');
    const confirm = screen.getByRole('dialog', { name: 'Delete Collection' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('heading', { name: 'Select a collection' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/collections');
  });
});

describe('collections sidebar shortcut', () => {
  it('collapses and expands with g c without taking focus', async () => {
    renderShell('/daily');
    await findSidebar();
    const toggle = await findToggle();
    pressToggleShortcut();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    pressToggleShortcut();
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.body).toHaveFocus();
  });

  it('works while the button has focus', async () => {
    renderShell('/daily');
    const toggle = await findToggle();
    toggle.focus();
    pressToggleShortcut();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });

  it('is listed with the other shortcuts', async () => {
    renderShell('/daily');
    await findToggle();
    press('?');
    const row = within(screen.getByRole('dialog', { name: 'Keyboard Shortcuts' })).getByRole('row', { name: /Expand or collapse collections/ });
    expect(row).toHaveTextContent(/g.*c/);
  });
});

describe('collections drawer on phones', () => {
  beforeEach(() => setViewportWidth(390));

  it('is closed on arrival and opens as a modal from the Collections tab, over the current screen', async () => {
    const { router } = renderShell('/daily');
    await shellSettled();
    expect(querySidebar()).toBeNull();
    const tab = await findCollectionsTab();
    expect(tab).toHaveAttribute('aria-haspopup', 'dialog');
    expect(tab).toHaveAttribute('aria-expanded', 'false');

    const drawer = await openDrawer();
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    expect(drawer).toHaveFocus();
    expect(tab).toHaveAttribute('aria-expanded', 'true');
    expect(within(drawer).queryByRole('button', { name: 'Collections sidebar' })).toBeNull();
    expect(router.state.location.pathname).toBe('/daily');
  });

  it('opens a collection and goes away', async () => {
    const { router } = renderShell('/daily');
    const drawer = await openDrawer();
    fireEvent.click(within(drawer).getByRole('link', { name: 'Home' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
    expect(router.state.location.pathname).toBe(`/collection/${HOME_ID}`);
    expect(querySidebar()).toBeNull();
  });

  it('closes when the open collection is picked again', async () => {
    const { router } = renderShell(`/collection/${WORK_ID}`);
    const drawer = await openDrawer();
    fireEvent.click(within(drawer).getByRole('link', { name: 'Work' }));
    expect(querySidebar()).toBeNull();
    expect(router.state.location.pathname).toBe(`/collection/${WORK_ID}`);
  });

  it('stays open when a collection is opened in a new tab', async () => {
    renderShell('/daily');
    const drawer = await openDrawer();
    fireEvent.click(within(drawer).getByRole('link', { name: 'Home' }), { ctrlKey: true });
    expect(drawer).toBeInTheDocument();
  });

  it('returns focus to the tab from the close button and from Esc', async () => {
    renderShell('/daily');
    const drawer = await openDrawer();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    expect(querySidebar()).toBeNull();
    expect(await findCollectionsTab()).toHaveFocus();

    await openDrawer();
    press('Escape');
    expect(querySidebar()).toBeNull();
    expect(await findCollectionsTab()).toHaveFocus();
  });

  it('closes on Esc before task details', async () => {
    renderShell('/daily');
    await openDrawer();
    act(() => useTaskDetailStore.setState({ taskId: 'task-1' }));
    press('Escape');
    expect(querySidebar()).toBeNull();
    expect(useTaskDetailStore.getState().taskId).toBe('task-1');
    press('Escape');
    expect(useTaskDetailStore.getState().taskId).toBeNull();
  });

  it('saves a rename in progress when the scrim is pressed', async () => {
    renderShell('/daily');
    const drawer = await openDrawer();
    startRename(drawer, 'Home', 'House');
    fireEvent.click(drawer.previousElementSibling!);
    expect(querySidebar()).toBeNull();
    expect(apiUpdateCollection).toHaveBeenCalledExactlyOnceWith(HOME_ID, { name: 'House' });
  });

  it('keeps the name field when a text selection ends on the scrim', async () => {
    renderShell('/daily');
    const drawer = await openDrawer();
    startRename(drawer, 'Home', 'House');
    const scrim = drawer.previousElementSibling!;
    fireEvent.pointerDown(nameField());
    fireEvent.pointerUp(scrim);
    // Browsers send the click to the closest element that holds both ends of the press.
    fireEvent.click(drawer.parentElement!);
    expect(nameField()).toHaveValue('House');
    expect(apiUpdateCollection).not.toHaveBeenCalled();
  });

  it('closes and saves a rename in progress when the browser goes back', async () => {
    const { router } = renderShell('/daily', `/collection/${WORK_ID}`);
    startRename(await openDrawer(), 'Home', 'House');
    await act(() => router.navigate(-1));
    expect(await screen.findByRole('heading', { name: 'Daily' })).toBeVisible();
    expect(querySidebar()).toBeNull();
    expect(apiUpdateCollection).toHaveBeenCalledExactlyOnceWith(HOME_ID, { name: 'House' });
  });

  it('drops a name being typed on Esc before it closes', async () => {
    renderShell('/daily');
    const drawer = await openDrawer();
    startRename(drawer, 'Home', 'House');
    press('Escape');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(drawer).toHaveFocus();
    press('Escape');
    expect(drawer).not.toBeInTheDocument();
    expect(apiUpdateCollection).not.toHaveBeenCalled();
  });

  it('keeps Tab inside', async () => {
    renderShell('/daily');
    const drawer = await openDrawer();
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
    const drawer = await openDrawer();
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
    const drawer = await openDrawer();
    fireEvent.contextMenu(within(drawer).getByRole('link', { name: 'Home' }), { clientX: 100, clientY: 100 });
    expect(screen.queryByRole('menuitem', { name: /Split/ })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeVisible();
  });

  it('opens from the landing, with or without the name field ready', async () => {
    renderShell('/collections');
    await shellSettled();
    fireEvent.click(screen.getByRole('button', { name: 'Open collections' }));
    const drawer = screen.getByRole('dialog', { name: 'Collection tree' });
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('button', { name: 'New collection' }));
    expect(nameField()).toHaveFocus();
  });
});
