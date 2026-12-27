import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TopBar } from '../nav/TopBar';
import { MenuButton } from '../toolbar/MenuButton';
import { isProduction } from '../../utils/environment';
import { apiUpdatePreferences } from '../../api/client';
import { useCollectionsSidebarStore } from '../../stores/collectionsSidebarStore';

vi.mock('../../utils/environment', () => ({ isProduction: vi.fn(() => false) }));

const state = vi.hoisted(() => ({
  style: 'icon-left', mobile: false, admin: false, dragging: false,
  mutate: vi.fn(), logout: vi.fn(), droppable: vi.fn(), visibility: vi.fn(), query: vi.fn(), hideCompleted: false, completedLast: undefined as boolean | undefined, fullWidth: false, setFullWidth: vi.fn(),
}));
vi.mock('../../hooks/useFullWidth', () => ({ useFullWidth: () => ({ fullWidth: state.fullWidth, setFullWidth: state.setFullWidth }) }));
vi.mock('../../hooks/usePreferences', () => ({ usePreferences: () => ({ data: { navStyle: state.style } }) }));
vi.mock('../../hooks/useUpdatePreferences', () => ({ useUpdatePreferences: () => ({ mutate: state.mutate, isPending: false, isError: false }) }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({
  user: { displayName: 'Alex Writer', email: 'alex@example.com', role: state.admin ? 'admin' : 'user' }, logout: state.logout,
}) }));
vi.mock('../../contexts/usePlannerDrag', () => ({ usePlannerDrag: () => ({ activeDrag: state.dragging ? { kind: 'task' } : null, overId: state.dragging ? 'topbar-inbox' : null }) }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: (options: { queryKey: string[]; enabled?: boolean }) => (state.query(options), {
    data: options.queryKey[0] === 'preferences' ? { hideCompletedTasks: state.hideCompleted, moveCompletedToEnd: state.completedLast, showNotes: true, background: 'beige' } : [{ id: 'inbox-id', isInbox: true }],
  }),
  useQueryClient: () => ({ invalidateQueries: vi.fn(), cancelQueries: vi.fn(), getQueryData: vi.fn(), setQueryData: vi.fn() }),
  useMutation: ({ mutationFn }: { mutationFn: (value: unknown) => unknown }) => ({ isPending: false, mutate: (value: unknown) => { state.visibility(value); mutationFn(value); } }),
}));
vi.mock('../../api/client', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api/client')>()), fetchPreferences: vi.fn(), apiUpdatePreferences: vi.fn(async () => ({})) }));
vi.mock('@dnd-kit/core', () => ({ useDroppable: (options: unknown) => { state.droppable(options); return { setNodeRef: vi.fn() }; } }));

function LocationProbe() {
  const { pathname } = useLocation();
  return <div data-testid="location-probe">{pathname}</div>;
}

function renderBar(route = '/daily/list') {
  const onOpenSearch = vi.fn();
  const onOpenShortcuts = vi.fn();
  const view = render(
    <MemoryRouter initialEntries={[route]}>
      <TopBar onOpenSearch={onOpenSearch} onOpenShortcuts={onOpenShortcuts} />
      <MenuButton label="View">{() => <button type="button" role="menuitem">List</button>}</MenuButton>
      <LocationProbe />
    </MemoryRouter>,
  );
  return { ...view, onOpenSearch, onOpenShortcuts };
}

beforeEach(() => {
  vi.clearAllMocks();
  useCollectionsSidebarStore.setState({ isDrawerOpen: false });
  vi.mocked(isProduction).mockReturnValue(false);
  state.style = 'icon-left'; state.mobile = false; state.admin = false; state.dragging = false;
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: state.mobile, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
});

describe('TopBar', () => {
  it.each([false, true])('renders the joined wordmark with production=%s', (production) => {
    vi.mocked(isProduction).mockReturnValue(production);
    const { container } = renderBar();
    const brand = container.querySelector('.topbar-brand-name');
    expect(brand?.firstChild?.textContent).toBe('Bullet');
    expect(brand?.querySelector('b')).toHaveTextContent(/^Planner$/);
    expect(brand).toHaveTextContent(production ? /^BulletPlanner$/ : /^BulletPlanner dev$/);
    expect(brand?.querySelector('em') !== null).toBe(!production);
  });

  it.each(['text', 'icon-left', 'icon-top'])('renders %s with one active primary link', (style) => {
    state.style = style;
    const { container } = renderBar();
    expect(container.querySelector('.topbar')).toHaveAttribute('data-nav-style', style);
    expect(screen.getByRole('link', { name: 'Daily' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Inbox' })).not.toHaveAttribute('aria-current');
  });

  it('releases navigation focus after a pointer click', () => {
    renderBar('/inbox');
    const daily = screen.getByRole('link', { name: 'Daily' });
    daily.focus();
    fireEvent.click(daily, { detail: 1 });
    expect(daily).not.toHaveFocus();
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/daily');
  });

  it('preserves navigation focus for keyboard activation', () => {
    renderBar('/inbox');
    const daily = screen.getByRole('link', { name: 'Daily' });
    daily.focus();
    fireEvent.click(daily, { detail: 0 });
    expect(daily).toHaveFocus();
  });

  it('links Daily, Inbox and Habits on desktop, where the sidebar holds collections', () => {
    renderBar();
    const nav = within(screen.getByRole('navigation'));
    expect(nav.getAllByRole('link').map((link) => link.textContent)).toEqual([expect.stringMatching(/Daily$/), 'Inbox', 'Habits']);
    expect(nav.queryByRole('button')).toBeNull();
  });

  it.each([
    ['/collections', true],
    ['/collection/example', true],
    ['/daily/list', false],
  ])('on phones at %s the Collections tab is active=%s', (route, active) => {
    state.mobile = true;
    renderBar(route);
    const tab = screen.getByRole('button', { name: 'Collections' });
    if (active) expect(tab).toHaveAttribute('aria-current', 'page');
    else expect(tab).not.toHaveAttribute('aria-current');
    expect(tab.classList.contains('topbar-item--active')).toBe(active);
  });

  it('opens the drawer from the Collections tab without leaving the screen', () => {
    state.mobile = true;
    renderBar('/inbox');
    const tab = screen.getByRole('button', { name: 'Collections' });
    expect(tab).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(tab);
    expect(tab).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/inbox');
  });

  it('keeps only the latest toolbar or Planner menu open, including keyboard activation', () => {
    renderBar();
    const planner = screen.getByRole('button', { name: 'Planner menu' });
    const view = screen.getByRole('button', { name: 'View' });
    fireEvent.click(planner);
    fireEvent.click(view, { detail: 0 });
    expect(screen.getAllByRole('menu')).toEqual([screen.getByRole('menu', { name: 'View' })]);
    expect(planner).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(planner, { detail: 0 });
    expect(view).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByRole('menu')).toHaveLength(1);
  });

  it('lays out wordmark, tabs and actions inside one centered row', () => {
    const { container } = renderBar();
    const row = container.querySelector('.topbar > .topbar-row');
    expect(row).not.toBeNull();
    expect([...row!.children].map((child) => child.className.split(' ')[0])).toEqual(['topbar-brand', 'topbar-nav', 'topbar-actions']);
    const actions = row!.querySelector('.topbar-actions')!;
    expect(actions.lastElementChild).toBe(screen.getByRole('button', { name: 'Planner menu' }));
  });

  it('uses the Planner icon as the menu button on every width', () => {
    for (const mobile of [false, true]) {
      state.mobile = mobile;
      const { unmount } = renderBar();
      const button = screen.getByRole('button', { name: 'Planner menu' });
      expect(button.querySelector('img.planner-icon-light')).not.toBeNull();
      expect(button).not.toHaveTextContent('AW');
      unmount();
    }
  });

  it('shows completed tasks, notes and the theme in the planner menu', () => {
    state.hideCompleted = true;
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Planner menu' }));
    expect(screen.getByRole('menuitemradio', { name: 'Completed tasks' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('menuitemradio', { name: 'Notes' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Completed tasks' }));
    expect(state.visibility).toHaveBeenCalledWith({ key: 'hideCompletedTasks', value: false });
    state.hideCompleted = false;
  });

  it('toggles completed tasks last from the planner menu, on by default', () => {
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Planner menu' }));
    const item = screen.getByRole('menuitemradio', { name: 'Completed tasks last' });
    expect(item).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(item);
    expect(state.visibility).toHaveBeenCalledWith({ key: 'moveCompletedToEnd', value: false });
    expect(apiUpdatePreferences).toHaveBeenCalledWith({ moveCompletedToEnd: false });
  });

  it('shows completed tasks last unchecked when turned off, and disabled while completed tasks are hidden', () => {
    state.completedLast = false;
    const { unmount } = renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Planner menu' }));
    expect(screen.getByRole('menuitemradio', { name: 'Completed tasks last' })).toHaveAttribute('aria-checked', 'false');
    unmount();
    state.completedLast = undefined;
    state.hideCompleted = true;
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Planner menu' }));
    expect(screen.getByRole('menuitemradio', { name: 'Completed tasks last' })).toHaveAttribute('aria-disabled', 'true');
    state.hideCompleted = false;
  });

  it('toggles full width from the planner menu on desktop only', () => {
    state.fullWidth = true;
    const { unmount } = renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Planner menu' }));
    const item = screen.getByRole('menuitemradio', { name: /Full width/ });
    expect(item).toHaveAttribute('aria-checked', 'true');
    expect(item).toHaveTextContent('v f');
    fireEvent.click(item);
    expect(state.setFullWidth).toHaveBeenCalledWith(false);
    state.fullWidth = false;
    unmount();

    state.mobile = true;
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Planner menu' }));
    expect(screen.queryByRole('menuitemradio', { name: /Full width/ })).toBeNull();
  });

  it('opens one menu with name, version, identity, utilities and logout', () => {
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Planner menu' }));
    const menu = screen.getByRole('menu');
    expect(menu.querySelector('.topbar-menu-brand')).toHaveTextContent(/BulletPlanner/);
    expect(menu.querySelector('.topbar-menu-brand')).toHaveTextContent(/v\d+\.\d+\.\d+/);
    expect(screen.getByText('Alex Writer')).toBeInTheDocument();
    expect(screen.getByText('alex@example.com')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Settings/ })).toHaveTextContent('g s');
    expect(screen.getByRole('menuitem', { name: /Help/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Keyboard shortcuts/i })).toHaveTextContent('?');
    expect(screen.queryByRole('menuitem', { name: 'Search' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Users' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Logout' }));
    expect(state.logout).toHaveBeenCalledOnce();
  });

  it('shows admin destinations in the menu', () => {
    state.admin = true;
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Planner menu' }));
    for (const name of ['Dashboard', 'Users', 'Compare', 'Styleguide']) expect(screen.getByRole('menuitem', { name })).toBeInTheDocument();
  });

  it('offers the update refresh in the menu on desktop too', () => {
    render(<MemoryRouter><TopBar onOpenSearch={vi.fn()} onOpenShortcuts={vi.fn()} updateAvailable /></MemoryRouter>);
    const button = screen.getByRole('button', { name: 'Planner menu' });
    expect(button.querySelector('.topbar-update-dot')).not.toBeNull();
    fireEvent.click(button);
    expect(screen.getByRole('menuitem', { name: /New version available/ })).toBeInTheDocument();
  });

  it.each(['/settings/general', '/history', '/help', '/changelog', '/admin/users', '/styleguide'])('marks the menu button current on %s', (route) => {
    renderBar(route);
    expect(screen.getByRole('button', { name: 'Planner menu' })).toHaveAttribute('aria-current', 'page');
  });

  it('navigates to /changelog when clicking the desktop topbar version link', () => {
    renderBar('/daily/list');
    const versionLink = screen.getByRole('link', { name: /What's new on v\d+\.\d+\.\d+/ });
    expect(versionLink).toHaveClass('topbar-version');
    expect(versionLink).toHaveAttribute('href', '/changelog');
    fireEvent.click(versionLink);
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/changelog');
  });

  it.each([false, true])('navigates to /changelog when clicking the planner-menu version with mobile=%s', (mobile) => {
    state.mobile = mobile;
    renderBar('/daily/list');
    fireEvent.click(screen.getByRole('button', { name: 'Planner menu' }));
    const menuVersion = screen.getByRole('menu').querySelector('.topbar-menu-version');
    expect(menuVersion?.tagName).toBe('A');
    expect(menuVersion).toHaveAttribute('href', '/changelog');
    expect(menuVersion).toHaveAccessibleName(/What's new on v\d+\.\d+\.\d+/);
    fireEvent.click(menuVersion!);
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/changelog');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('leaves the menu button plain on primary tabs', () => {
    renderBar('/inbox');
    expect(screen.getByRole('button', { name: 'Planner menu' })).not.toHaveAttribute('aria-current');
  });

  it('closes an open trigger without reopening and restores focus', () => {
    renderBar();
    const trigger = screen.getByRole('button', { name: 'Planner menu' });
    fireEvent.click(trigger);
    fireEvent.mouseDown(trigger);
    fireEvent.click(trigger);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens search and shortcuts using existing callbacks', () => {
    const { onOpenSearch, onOpenShortcuts } = renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(onOpenSearch).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Planner menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Keyboard shortcuts/i }));
    expect(onOpenShortcuts).toHaveBeenCalledOnce();
  });

  it('puts phone utilities in the menu without keyboard hints', () => {
    state.mobile = true;
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Planner menu' }));
    expect(screen.getByRole('menu').querySelector('.topbar-menu-brand')).toHaveTextContent(/BulletPlanner/);
    expect(screen.getByRole('menuitem', { name: 'Search' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByText('g s')).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Keyboard shortcuts/i })).not.toBeInTheDocument();
  });

  it('uses the inbox tray icon for Inbox', () => {
    renderBar();
    expect(screen.getByRole('link', { name: 'Inbox' }).querySelector('svg.lucide-inbox')).not.toBeNull();
  });

  it('draws Daily as a plain square with a bold day and no binder rings', () => {
    renderBar();
    const day = screen.getByTestId('daily-day-number');
    expect(day).toHaveAttribute('font-weight', '700');
    const svg = day.closest('svg')!;
    expect(svg.querySelector('path')).toBeNull();
    expect(svg.querySelectorAll('rect')).toHaveLength(2);
  });

  it('changes style through checked context menu choices', () => {
    const { container } = renderBar();
    fireEvent.contextMenu(container.querySelector('.topbar')!, { clientX: 40, clientY: 20 });
    expect(screen.getByRole('menuitemradio', { name: 'Text right' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Text only' }));
    expect(state.mutate).toHaveBeenCalledWith({ navStyle: 'text' });
  });

  it('leaves the browser menu alone on shift + right click', () => {
    const { container } = renderBar();
    const notPrevented = fireEvent.contextMenu(container.querySelector('.topbar')!, { clientX: 40, clientY: 20, shiftKey: true });
    expect(notPrevented).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('offers one show-text toggle on phones that leaves the saved style alone', () => {
    state.mobile = true; state.style = 'icon-top';
    window.localStorage.removeItem('planner.phoneLabels');
    const { container } = renderBar();
    fireEvent.contextMenu(container.querySelector('.topbar')!, { clientX: 40, clientY: 20 });
    expect(screen.queryByRole('menuitemradio', { name: 'Text only' })).toBeNull();
    const toggle = screen.getByRole('menuitemradio', { name: 'Show text' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(toggle);
    expect(container.querySelector('.topbar')).toHaveAttribute('data-phone-labels', 'hidden');
    expect(window.localStorage.getItem('planner.phoneLabels')).toBe('hidden');
    expect(state.mutate).not.toHaveBeenCalled();
  });

  it('registers Inbox as a collection target and suppresses drag navigation', () => {
    state.dragging = true;
    renderBar('/habits');
    expect(state.droppable).toHaveBeenCalledWith(expect.objectContaining({ id: 'topbar-inbox', data: { kind: 'collection', collectionId: 'inbox-id', isInbox: true, parentId: null } }));
    const inbox = screen.getByRole('link', { name: 'Inbox' });
    expect(inbox).toHaveAttribute('data-drop-target', 'true');
    expect(fireEvent.click(inbox)).toBe(false);
  });

  it('fetches collections for the Inbox target only while a task is dragged', () => {
    renderBar();
    expect(state.query).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['collections'], enabled: false }));
    // Registered before the drag so it is measured with the other drop targets.
    expect(state.droppable).toHaveBeenCalledWith(expect.objectContaining({ id: 'topbar-inbox' }));
    expect(state.droppable).not.toHaveBeenCalledWith(expect.objectContaining({ disabled: true }));

    state.dragging = true;
    renderBar();
    expect(state.query).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['collections'], enabled: true }));
  });

  // Phone Safari failed to switch to Inbox while its link sat in an extra droppable
  // wrapper; every tab must be a direct child of the nav so they lay out and hit-test alike.
  it('renders Inbox as a direct nav child like every other tab', () => {
    state.mobile = true; state.style = 'icon-top';
    renderBar();
    const nav = screen.getByRole('navigation');
    expect([...nav.children].map((tab) => tab.textContent)).toEqual([expect.stringMatching(/Daily$/), 'Inbox', 'Habits', 'Collections']);
  });

  it('navigates to Inbox on click when nothing is dragged', () => {
    renderBar('/habits');
    const inbox = screen.getByRole('link', { name: 'Inbox' });
    fireEvent.click(inbox);
    expect(inbox).toHaveAttribute('aria-current', 'page');
  });

  it('keeps the calendar day current across midnight', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.setSystemTime(new Date(2026, 8, 23, 23, 59));
      renderBar();
      expect(screen.getByTestId('daily-day-number')).toHaveTextContent('23');
      act(() => { vi.advanceTimersByTime(120000); });
      expect(screen.getByTestId('daily-day-number')).toHaveTextContent('24');
    } finally { vi.useRealTimers(); }
  });

  it('does not focus the topbar header when dismissing the right-click style menu', () => {
    const { container } = renderBar();
    const topbar = container.querySelector('.topbar') as HTMLElement;
    expect(topbar).not.toHaveAttribute('tabindex');
    fireEvent.contextMenu(topbar, { clientX: 40, clientY: 20 });
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(topbar).not.toHaveFocus();
  });

  it('restores focus to the active topbar link when the style menu closes after Shift+F10', () => {
    renderBar();
    const daily = screen.getByRole('link', { name: 'Daily' });
    daily.focus();
    fireEvent.keyDown(daily, { key: 'F10', shiftKey: true });
    expect(screen.getByRole('menuitemradio', { name: 'Text right' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(daily).toHaveFocus();
  });
});
