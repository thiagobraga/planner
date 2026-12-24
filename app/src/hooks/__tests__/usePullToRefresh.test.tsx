import { useRef } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSyncStatus } from '../../utils/socket';
import { usePullToRefresh } from '../usePullToRefresh';

vi.mock('../../utils/socket', () => ({ getSyncStatus: vi.fn() }));

const loadTasks = vi.fn();
const START_Y = 100;

function Page() {
  const rootRef = useRef<HTMLDivElement>(null);
  const { phase } = usePullToRefresh(rootRef);
  const { data } = useQuery({ queryKey: ['tasks'], queryFn: loadTasks });
  return (
    <main data-testid="main">
      <div ref={rootRef} data-testid="phase">{phase}</div>
      <div data-testid="pane">
        <p data-testid="row">{data as string}</p>
        <input aria-label="title" />
        <textarea aria-label="notes" />
        <div aria-label="editable" role="textbox" contentEditable tabIndex={0} suppressContentEditableWarning />
        <input type="checkbox" aria-label="done" />
      </div>
    </main>
  );
}

type TouchType = 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel';

function touchEvent(type: TouchType, ys: number[], at: number) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    touches: { value: ys.map((clientY) => ({ clientX: 50, clientY })) },
    timeStamp: { value: at },
  });
  return event;
}

const row = () => screen.getByTestId('row');
const phase = () => screen.getByTestId('phase').textContent;

function send(type: TouchType, ys: number[], { at = 50, target = row() as Element } = {}) {
  const event = touchEvent(type, ys, at);
  fireEvent(target, event);
  return event;
}

function pullDown(by = 300) {
  send('touchstart', [START_Y], { at: 0 });
  send('touchmove', [START_Y + by]);
}

async function wait(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
}

async function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const view = render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);
  await wait(10);
  expect(row()).toHaveTextContent('first');
  loadTasks.mockClear();
  return view;
}

describe('usePullToRefresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(getSyncStatus).mockReturnValue('connected');
    loadTasks.mockReset().mockResolvedValueOnce('first').mockResolvedValue('second');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('loads the page data once after a full pull is let go', async () => {
    await renderPage();
    pullDown();
    expect(phase()).toBe('pulling');
    expect(loadTasks).not.toHaveBeenCalled();

    send('touchend', []);
    expect(phase()).toBe('refreshing');
    await wait(400);
    expect(row()).toHaveTextContent('second');
    expect(phase()).toBe('refreshing');

    await wait(200);
    expect(phase()).toBe('idle');
    expect(loadTasks).toHaveBeenCalledTimes(1);
  });

  it('keeps refreshing until slow data arrives, whatever the finger does', async () => {
    await renderPage();
    loadTasks.mockImplementation(() => new Promise((resolve) => { setTimeout(resolve, 3_000, 'slow'); }));
    pullDown();
    send('touchend', []);
    await wait(2_000);
    pullDown();
    send('touchend', []);
    expect(phase()).toBe('refreshing');
    await wait(1_100);
    expect(row()).toHaveTextContent('slow');
    expect(phase()).toBe('idle');
    expect(loadTasks).toHaveBeenCalledTimes(1);
  });

  it('loads nothing after a short pull or one that is pushed back', async () => {
    await renderPage();
    pullDown(40);
    expect(phase()).toBe('pulling');
    send('touchend', []);
    expect(phase()).toBe('idle');

    pullDown();
    send('touchmove', [START_Y + 10], { at: 600 });
    expect(phase()).toBe('pulling');
    send('touchend', []);
    await wait(1_000);
    expect(phase()).toBe('idle');
    expect(loadTasks).not.toHaveBeenCalled();
  });

  it('stops the page from scrolling only once it is a pull', async () => {
    await renderPage();
    send('touchstart', [START_Y], { at: 0 });
    expect(send('touchmove', [START_Y + 5]).defaultPrevented).toBe(false);
    expect(send('touchmove', [START_Y + 30]).defaultPrevented).toBe(true);
    send('touchcancel', []);
    expect(send('touchmove', [START_Y + 60]).defaultPrevented).toBe(false);
  });

  it('keeps a pull from tapping the row under the finger, and leaves taps alone', async () => {
    await renderPage();
    pullDown(12);
    expect(send('touchend', []).defaultPrevented).toBe(true);

    send('touchstart', [START_Y], { at: 0 });
    expect(send('touchend', []).defaultPrevented).toBe(false);
  });

  it.each(['main', 'pane'])('does not start while the %s is scrolled', async (scroller) => {
    await renderPage();
    screen.getByTestId(scroller).scrollTop = 1;
    pullDown();
    expect(phase()).toBe('idle');

    screen.getByTestId(scroller).scrollTop = 0;
    pullDown();
    expect(phase()).toBe('pulling');
  });

  it.each(['title', 'notes', 'editable'])('does not start while the %s field has focus', async (label) => {
    await renderPage();
    act(() => screen.getByLabelText(label).focus());
    pullDown();
    expect(phase()).toBe('idle');

    act(() => screen.getByLabelText(label).blur());
    pullDown();
    expect(phase()).toBe('pulling');
  });

  it('starts after a checkbox was tapped, which leaves it focused', async () => {
    await renderPage();
    act(() => screen.getByLabelText('done').focus());
    pullDown();
    expect(phase()).toBe('pulling');
  });

  it('does not start without a network or without a live sync connection', async () => {
    await renderPage();
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    pullDown();
    expect(phase()).toBe('idle');

    onLine.mockReturnValue(true);
    vi.mocked(getSyncStatus).mockReturnValue('disconnected');
    pullDown();
    expect(phase()).toBe('idle');

    vi.mocked(getSyncStatus).mockReturnValue('connected');
    pullDown();
    expect(phase()).toBe('pulling');
  });

  it('ends when a second finger lands, inside or outside the page', async () => {
    await renderPage();
    pullDown();
    expect(phase()).toBe('pulling');
    send('touchstart', [START_Y + 300, 200]);
    expect(phase()).toBe('idle');
    send('touchend', [200]);
    send('touchend', []);

    pullDown();
    send('touchmove', [START_Y + 310, 20]);
    expect(phase()).toBe('idle');
    send('touchend', []);
    await wait(1_000);
    expect(loadTasks).not.toHaveBeenCalled();
  });

  it('ends without loading when the system takes the touch', async () => {
    await renderPage();
    pullDown();
    expect(phase()).toBe('pulling');
    send('touchcancel', []);
    await wait(1_000);
    expect(phase()).toBe('idle');
    expect(loadTasks).not.toHaveBeenCalled();
  });

  it('gives way when the row was already picked up', async () => {
    await renderPage();
    const claim = (event: Event) => event.preventDefault();
    row().addEventListener('touchmove', claim);
    pullDown();
    expect(phase()).toBe('idle');

    row().removeEventListener('touchmove', claim);
    pullDown();
    expect(phase()).toBe('pulling');
  });

  it('still ends when the touched row leaves the page', async () => {
    await renderPage();
    const child = document.createElement('span');
    row().append(child);
    send('touchstart', [START_Y], { at: 0, target: child });
    send('touchmove', [START_Y + 40], { target: child });
    expect(phase()).toBe('pulling');
    child.remove();
    send('touchend', [], { target: child });
    expect(phase()).toBe('idle');
  });

  it('shows a failure for a moment and keeps the data', async () => {
    await renderPage();
    loadTasks.mockReset().mockRejectedValue(new Error('down'));
    pullDown();
    send('touchend', []);
    await wait(600);
    expect(phase()).toBe('failed');
    expect(row()).toHaveTextContent('first');

    await wait(2_000);
    expect(phase()).toBe('failed');
    await wait(600);
    expect(phase()).toBe('idle');
  });

  it.each([['refreshing', 100], ['failed', 600]])('leaves no timer behind when it unmounts while %s', async (expected, ms) => {
    const { unmount } = await renderPage();
    loadTasks.mockReset().mockRejectedValue(new Error('down'));
    pullDown();
    send('touchend', []);
    await wait(ms);
    expect(phase()).toBe(expected);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('starts no timer when slow data fails after it unmounts', async () => {
    const { unmount } = await renderPage();
    loadTasks.mockReset().mockImplementation(() => new Promise((_, reject) => { setTimeout(reject, 1_000, new Error('down')); }));
    pullDown();
    send('touchend', []);
    await wait(700);
    expect(phase()).toBe('refreshing');
    unmount();
    await wait(400);
    expect(vi.getTimerCount()).toBe(0);
  });
});
