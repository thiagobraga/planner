// @vitest-environment jsdom
// happy-dom drops the forward entries on replaceState; browsers and jsdom keep them.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/I18nContext';
import { useTaskDetailController } from '../../hooks/useTaskDetailController';
import { closeTaskDetails, openTaskDetails, useTaskDetailStore } from '../../stores/taskDetailStore';
import { BackExitToast } from '../BackExitToast';

vi.mock('../../utils/detailPrefetch', () => ({ warmTaskDetail: vi.fn() }));

const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const TASK_ID = '11111111-1111-4111-8111-111111111111';
const OUTSIDE = '/outside';
const MESSAGE = 'Press back again to exit';

function runAs(userAgent: string, standalone: boolean) {
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: standalone && query === '(display-mode: standalone)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }) as unknown as MediaQueryList);
}

function Screen() {
  const taskId = useTaskDetailController();
  const { pathname } = useLocation();
  return (
    <>
      <p data-testid="screen">{taskId ? `${pathname} with task` : pathname}</p>
      <Link to="/inbox">Inbox</Link>
    </>
  );
}

/** Opens the app on top of an entry that stands for whatever was there before it. */
function openApp(path = '/daily') {
  window.history.pushState(null, '', OUTSIDE);
  window.history.pushState(null, '', path);
  return render(
    <I18nProvider>
      <BrowserRouter>
        <Routes>
          <Route path="*" element={<Screen />} />
        </Routes>
        <BackExitToast />
      </BrowserRouter>
    </I18nProvider>,
  );
}

async function settleHistory(leave: () => void) {
  await act(async () => {
    const popped = new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }));
    leave();
    await popped;
  });
}

const pressBack = () => settleHistory(() => window.history.back());
const touch = () => fireEvent.pointerDown(document.body);
const tapInbox = () => {
  fireEvent.pointerDown(screen.getByText('Inbox'));
  fireEvent.click(screen.getByText('Inbox'));
};
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const hasLeft = () => window.location.pathname === OUTSIDE;

describe('BackExitToast', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    runAs(ANDROID, true);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    useTaskDetailStore.setState({ taskId: null, origin: null, navigator: null });
  });

  it('asks on the first back at the root and leaves on the second', async () => {
    openApp();
    touch();

    await pressBack();
    expect(screen.getByRole('status')).toHaveTextContent(MESSAGE);
    expect(screen.getByTestId('screen')).toHaveTextContent('/daily');
    expect(hasLeft()).toBe(false);

    await pressBack();
    expect(hasLeft()).toBe(true);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('counts a key press as use of the app', async () => {
    openApp();
    fireEvent.keyDown(document.body, { key: 'a' });
    await pressBack();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('goes back through visited screens before it asks', async () => {
    openApp();
    tapInbox();
    expect(screen.getByTestId('screen')).toHaveTextContent('/inbox');

    await pressBack();
    expect(screen.getByTestId('screen')).toHaveTextContent('/daily');
    expect(screen.queryByRole('status')).toBeNull();

    await pressBack();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(hasLeft()).toBe(false);
  });

  it('shows the root screen when history jumps past its copy', async () => {
    openApp();
    tapInbox();
    await settleHistory(() => window.history.go(-2));
    expect(screen.getByTestId('screen')).toHaveTextContent('/daily');
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('hides after two seconds and asks again on the next back', async () => {
    openApp();
    touch();
    await pressBack();

    await wait(1999);
    expect(screen.getByRole('status')).toBeInTheDocument();
    await wait(1);
    expect(screen.queryByRole('status')).toBeNull();

    await pressBack();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(hasLeft()).toBe(false);
  });

  it('hides as soon as the app is used again', async () => {
    openApp();
    touch();
    await pressBack();

    tapInbox();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByTestId('screen')).toHaveTextContent('/inbox');

    await pressBack();
    expect(screen.getByTestId('screen')).toHaveTextContent('/daily');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('hides when the user goes forward instead', async () => {
    openApp();
    touch();
    await pressBack();
    expect(screen.getByRole('status')).toBeInTheDocument();
    await settleHistory(() => window.history.forward());
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('closes a task opened from the root without asking', async () => {
    openApp();
    touch();
    act(() => openTaskDetails(TASK_ID));
    expect(screen.getByTestId('screen')).toHaveTextContent('/daily with task');

    await settleHistory(() => closeTaskDetails());
    expect(screen.getByTestId('screen')).toHaveTextContent(/^\/daily$/);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('keeps a task from a shared link closed on the first back', async () => {
    openApp(`/daily?task=${TASK_ID}`);
    touch();
    act(() => closeTaskDetails());
    expect(screen.getByTestId('screen')).toHaveTextContent(/^\/daily$/);

    await pressBack();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByTestId('screen')).toHaveTextContent(/^\/daily$/);
    expect(window.location.search).toBe('');

    await pressBack();
    expect(hasLeft()).toBe(true);
  });

  it.each([
    ['an Android browser tab', ANDROID, false],
    ['the installed iOS app', IPHONE, true],
  ])('leaves on the first back in %s', async (_where, userAgent, standalone) => {
    runAs(userAgent, standalone);
    openApp();
    touch();
    await pressBack();
    expect(hasLeft()).toBe(true);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('leaves history alone once it is gone', () => {
    const { unmount } = openApp();
    unmount();
    const before = window.history.length;
    touch();
    expect(window.history.length).toBe(before);
  });
});
