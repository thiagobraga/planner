import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/I18nContext';
import { PullToRefresh } from '../PullToRefresh';

vi.mock('../../utils/socket', () => ({ getSyncStatus: () => 'connected' }));

const loadTasks = vi.fn();

function Page() {
  const { data } = useQuery({ queryKey: ['tasks'], queryFn: loadTasks });
  return <main><PullToRefresh /><p>{data as string}</p></main>;
}

function touch(type: string, y?: number, at = 50) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    touches: { value: y === undefined ? [] : [{ clientX: 50, clientY: y }] },
    timeStamp: { value: at },
  });
  fireEvent(screen.getByText('tasks'), event);
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const indicator = () => screen.getByRole('main').firstElementChild as HTMLElement;
const distance = () => indicator().style.getPropertyValue('--pull-distance');

async function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><I18nProvider><Page /></I18nProvider></QueryClientProvider>);
  await wait(10);
}

describe('PullToRefresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    loadTasks.mockReset().mockResolvedValue('tasks');
  });

  afterEach(() => vi.useRealTimers());

  it('follows the finger without announcing it, then announces the refresh', async () => {
    await renderPage();
    const status = screen.getByRole('status');
    expect(indicator()).toHaveClass('pull-to-refresh');
    expect(indicator()).toHaveAttribute('data-phase', 'idle');
    expect(distance()).toBe('0px');

    touch('touchstart', 100, 0);
    expect(indicator()).toHaveAttribute('data-phase', 'tracking');
    touch('touchmove', 140);
    const near = parseFloat(distance());
    touch('touchmove', 280);
    expect(indicator()).toHaveAttribute('data-phase', 'pulling');
    expect(near).toBeGreaterThan(0);
    expect(parseFloat(distance())).toBeGreaterThan(near);
    expect(status).toBeEmptyDOMElement();

    touch('touchend');
    expect(indicator()).toHaveAttribute('data-phase', 'refreshing');
    expect(parseFloat(distance())).toBeGreaterThan(0);
    expect(status).toHaveTextContent('Refreshing…');

    await wait(600);
    expect(indicator()).toHaveAttribute('data-phase', 'idle');
    expect(distance()).toBe('0px');
    expect(status).toBeEmptyDOMElement();
  });

  it('says when the refresh failed and keeps the page as it was', async () => {
    await renderPage();
    loadTasks.mockRejectedValue(new Error('down'));
    touch('touchstart', 100, 0);
    touch('touchmove', 400);
    touch('touchend');
    await wait(600);

    expect(screen.getByRole('status')).toHaveTextContent('Could not refresh.');
    expect(indicator()).toHaveAttribute('data-phase', 'failed');
    expect(screen.getByText('tasks')).toBeInTheDocument();

    await wait(2_600);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
