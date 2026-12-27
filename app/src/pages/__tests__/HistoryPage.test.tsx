import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as client from '../../api/client';
import { renderWithProviders } from '../../test/render';
import type { ActivityEntry, ActivityPage, ActivityQuery } from '../../types/activity';
import type { ApiCollection, Preferences } from '../../types/api';
import { HistoryPage } from '../HistoryPage';

const { handlers } = vi.hoisted(() => ({ handlers: new Set<() => void>() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
vi.mock('../../utils/socket', () => ({
  getSocketId: () => 'socket-1',
  getSocket: () => ({
    on: (_name: string, handler: () => void) => handlers.add(handler),
    off: (_name: string, handler: () => void) => handlers.delete(handler),
  }),
}));

const SESSION = { type: 'session', tokenId: null, grantId: null, label: null } as const;
const CLAUDE = { type: 'oauth', tokenId: null, grantId: 'g1', label: 'Claude' } as const;

let nextId = 0;
function entry(overrides: Partial<ActivityEntry> = {}): ActivityEntry {
  nextId += 1;
  return {
    id: `e${nextId}`, userId: 'me', userName: null, collectionId: 'dev', entityType: 'task', entityId: `t${nextId}`,
    eventType: 'task_created', createdAt: '2026-12-24T12:00:00.000Z', title: 'Buy milk', afterData: null, actor: SESSION,
    ...overrides,
  };
}

const fetchActivity = vi.spyOn(client, 'fetchActivity');
function serve(answer: (query: ActivityQuery) => Partial<ActivityPage>) {
  fetchActivity.mockImplementation((query = {}) => Promise.resolve({ events: [], nextCursor: null, ...answer(query) }));
}

const rows = () => screen.getAllByRole('listitem').map((row) => row.textContent);

beforeEach(() => {
  fetchActivity.mockReset();
  vi.spyOn(client, 'fetchPreferences').mockResolvedValue({ timeZone: 'America/Sao_Paulo' } as Preferences);
  vi.spyOn(client, 'fetchCollections').mockResolvedValue([
    { id: 'dev', name: 'Dev', parentId: null, orderValue: 0, isInbox: false, isArchived: false, color: '#bababa' },
  ] as unknown as ApiCollection[]);
});

describe('HistoryPage', () => {
  it('opens on my own changes and says what changed and where', async () => {
    serve(({ source }) => ({
      events: source === 'self'
        ? [entry({ eventType: 'task_updated', afterData: { fields: ['dueDate', 'dueTime', 'priority'] } })]
        : [entry({ title: 'Not mine' })],
    }));

    renderWithProviders(<HistoryPage />);

    await waitFor(() => expect(rows()).toEqual(['09:00 AMEdited "Buy milk": date, priority · Dev']));
    expect(screen.getByRole('button', { name: 'Mine' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('groups changes by day in the time zone of the preferences', async () => {
    serve(() => ({ events: [entry({ createdAt: '2026-12-24T03:30:00.000Z', title: 'Early' }), entry({ createdAt: '2026-12-24T02:30:00.000Z', title: 'Late' })] }));

    renderWithProviders(<HistoryPage />);

    const thursday = await screen.findByRole('region', { name: /Thu, Dec 24/ });
    expect(within(thursday).getByText(/Early/)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: /Wed, Dec 23/ })).getByText(/Late/)).toBeInTheDocument();
  });

  it('names who made each change when showing all', async () => {
    serve(({ source }) => ({
      events: source ? [] : [
        entry(),
        entry({ actor: CLAUDE }),
        entry({ userId: 'ana', userName: 'Ana', eventType: 'comment_created' }),
        entry({ userId: 'bob', actor: CLAUDE, entityType: 'section', eventType: 'section_deleted', title: 'Later' }),
      ],
    }));
    renderWithProviders(<HistoryPage />);

    fireEvent.click(screen.getByRole('button', { name: 'All' }));

    await waitFor(() => expect(rows()).toEqual([
      '09:00 AMCreated "Buy milk" · Dev · You',
      '09:00 AMCreated "Buy milk" · Dev · via Claude',
      '09:00 AMCommented on "Buy milk" · Dev · Ana',
      '09:00 AMDeleted section "Later" · Dev · Someone else via Claude',
    ]));
  });

  it('filters by collection and keeps the choice in the address', async () => {
    serve(({ collectionId }) => ({ events: [entry({ title: collectionId ? 'In Dev' : 'Anywhere' })] }));
    renderWithProviders(<HistoryPage />);
    await screen.findByText(/Anywhere/);

    fireEvent.click(screen.getByRole('button', { name: 'All collections' }));
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Dev' }));

    expect(await screen.findByText(/In Dev/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dev' })).toBeInTheDocument();
  });

  it('shows everything when the collection in the address no longer exists', async () => {
    serve(({ collectionId }) => ({ events: [entry({ title: collectionId ? 'Filtered' : 'Anywhere' })] }));

    renderWithProviders(<HistoryPage />, undefined, ['/history?collection=gone']);

    expect(await screen.findByText(/Anywhere/)).toBeInTheDocument();
  });

  it('loads older changes below the ones on screen', async () => {
    serve(({ cursor }) => cursor === 'next'
      ? { events: [entry({ title: 'Older' })] }
      : { events: [entry({ title: 'Newer' })], nextCursor: 'next' });
    renderWithProviders(<HistoryPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));

    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rows()[1]).toContain('Older');
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('offers to open a task, but not one it says was deleted', async () => {
    serve(() => ({ events: [entry({ title: 'Kept' }), entry({ title: 'Gone', eventType: 'task_deleted' })] }));
    renderWithProviders(<HistoryPage />);

    expect(await screen.findByRole('button', { name: 'Open "Kept"' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open "Gone"' })).not.toBeInTheDocument();
  });

  it('adds a change made while the page is open', async () => {
    let events = [entry({ title: 'First' })];
    serve(() => ({ events }));
    renderWithProviders(<HistoryPage />);
    await screen.findByText(/First/);

    events = [entry({ title: 'Second' }), ...events];
    act(() => handlers.forEach((handler) => handler()));

    expect(await screen.findByText(/Second/)).toBeInTheDocument();
  });

  it('explains an empty log', async () => {
    serve(() => ({}));
    renderWithProviders(<HistoryPage />);

    expect(await screen.findByText(/What you create, edit and complete shows up here/)).toBeInTheDocument();
  });

  it('recovers from a failed load', async () => {
    fetchActivity.mockRejectedValueOnce(new Error('offline'));
    fetchActivity.mockResolvedValue({ events: [entry()], nextCursor: null });
    renderWithProviders(<HistoryPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText(/Buy milk/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
