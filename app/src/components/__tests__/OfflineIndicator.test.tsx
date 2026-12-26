import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OfflineIndicator } from '../OfflineIndicator';

const auth = vi.hoisted(() => ({ isAuthenticated: true }));
const socket = vi.hoisted(() => ({ status: 'connected' }));

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../utils/socket', () => ({
  getSocket: () => ({ on: () => {}, off: () => {} }),
  getSyncStatus: () => socket.status,
}));

const setNavigatorOnLine = (value: boolean) =>
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, value });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('OfflineIndicator', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    auth.isAuthenticated = true;
    socket.status = 'connected';
    setNavigatorOnLine(true);
  });
  afterEach(() => {
    vi.useRealTimers();
    setNavigatorOnLine(true);
  });

  it('renders nothing when online', async () => {
    const { container } = render(<OfflineIndicator />);
    await wait(5000);
    expect(container.firstChild).toBeNull();
  });

  it('says so shortly after the browser loses the connection', async () => {
    setNavigatorOnLine(false);
    render(<OfflineIndicator />);
    await wait(500);
    expect(screen.getByRole('status')).toHaveTextContent(
      "Offline. Changes sync automatically when you're back online.",
    );
  });

  // Announcing a dropped socket at 500ms would flash a banner on every deploy
  // and session revalidation sweep, while a reconnect is still plausible.
  it('waits longer when only the socket is down', async () => {
    socket.status = 'disconnected';
    render(<OfflineIndicator />);
    await wait(1000);
    expect(screen.queryByRole('status')).toBeNull();
    await wait(2000);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('ignores the socket before sign-in', async () => {
    auth.isAuthenticated = false;
    socket.status = 'disconnected';
    render(<OfflineIndicator />);
    await wait(5000);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
