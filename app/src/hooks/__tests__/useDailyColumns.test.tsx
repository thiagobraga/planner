import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useDailyColumns } from '../useDailyColumns';
import { apiMoveTask, fetchDaily } from '../../api/client';
import type { DailyColumnsOptions } from '../../types/dailyBoard';
import type { Task } from '../../types/task';

vi.mock('../../api/client', () => ({ apiMoveTask: vi.fn(), fetchDaily: vi.fn() }));

const card = (id: string): Task => ({ id, title: id, priority: 4, isCompleted: false, orderValue: 0, type: 'task', dueDate: '2026-12-13' });
const typed = { title: 'new', labelIds: [], newTagNames: [] };
const full = [{ key: '2026-12-13', label: 'Today', tasks: [card('a'), card('b')] }];

function setup(overrides: Partial<DailyColumnsOptions> = {}) {
  const options: DailyColumnsOptions = {
    daily: { from: '2026-12-13', to: '2026-12-13', today: '2026-12-13', overdue: [], days: [], columnTotals: { 'day:2026-12-13': 3 } },
    from: '2026-12-13',
    to: '2026-12-13',
    paged: true,
    limits: { query: { groupBy: 'day', limits: {} }, loadMore: vi.fn(), grow: vi.fn() },
    sections: [{ key: '2026-12-13', label: 'Today', tasks: [card('a')] }],
    setSections: vi.fn(),
    toSections: () => full,
    todayKey: '2026-12-13',
    createCard: vi.fn().mockResolvedValue(card('new')),
    commitEdit: vi.fn().mockResolvedValue(card('b')),
    refreshDaily: vi.fn(),
    reorg: { showButton: true, state: 'idle', startPreview: vi.fn(), confirmReorganize: vi.fn(), cancelReorganize: vi.fn(), previewSections: null },
    ...overrides,
  };
  const client = new QueryClient();
  const { result } = renderHook(() => useDailyColumns(options), {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  return { options, result };
}

describe('useDailyColumns', () => {
  beforeEach(() => {
    vi.mocked(apiMoveTask).mockReset().mockResolvedValue({ moved: [], reordered: [] });
    vi.mocked(fetchDaily).mockReset().mockResolvedValue({} as never);
  });

  it('places a card added to a cut column below the last one shown, then makes room', async () => {
    const { options, result } = setup();
    await act(() => result.current.createInColumn(typed, '2026-12-13'));

    expect(apiMoveTask).toHaveBeenCalledWith('new', expect.objectContaining({ afterTaskId: 'a', position: 1 }));
    expect(options.limits.grow).toHaveBeenCalledWith('day:2026-12-13');
  });

  it('does not move a card added to a column that shows everything', async () => {
    const { result } = setup({ daily: undefined });
    await act(() => result.current.createInColumn(typed, '2026-12-13'));
    expect(apiMoveTask).not.toHaveBeenCalled();
  });

  it('makes room in the column of the typed day, not the one it was typed into', async () => {
    const { options, result } = setup({ from: '2026-12-12', createCard: vi.fn().mockResolvedValue(card('new')) });
    await act(() => result.current.createInColumn(typed, '2026-12-12'));

    expect(apiMoveTask).toHaveBeenCalledWith('new', expect.objectContaining({ dueDate: '2026-12-13', afterTaskId: 'a' }));
    expect(options.limits.grow).toHaveBeenCalledWith('day:2026-12-13');
  });

  it('leaves the columns alone when the typed day is not on the board', async () => {
    const { options, result } = setup({ createCard: vi.fn().mockResolvedValue({ ...card('new'), dueDate: '2026-12-20' }) });
    await act(() => result.current.createInColumn(typed, '2026-12-13'));

    expect(apiMoveTask).not.toHaveBeenCalled();
    expect(options.limits.grow).not.toHaveBeenCalled();
  });

  describe('after an edited title', () => {
    const twoDays = {
      from: '2026-12-12',
      sections: [
        { key: '2026-12-13', label: 'Today', tasks: [card('a')] },
        { key: '2026-12-12', label: 'Yesterday', tasks: [{ ...card('b'), dueDate: '2026-12-12' }] },
      ],
    };

    it('brings a card given another day into the column of that day', async () => {
      const { options, result } = setup(twoDays);
      await act(() => result.current.editInColumn('b', { ...typed, dueDate: '2026-12-13' }));

      expect(apiMoveTask).toHaveBeenCalledWith('b', expect.objectContaining({ dueDate: '2026-12-13', afterTaskId: 'a' }));
      expect(options.limits.grow).toHaveBeenCalledWith('day:2026-12-13');
    });

    it('leaves a card that stays on its day where it is', async () => {
      const { options, result } = setup({ ...twoDays, commitEdit: vi.fn().mockResolvedValue({ ...card('b'), dueDate: '2026-12-12' }) });
      await act(() => result.current.editInColumn('b', typed));

      expect(apiMoveTask).not.toHaveBeenCalled();
      expect(options.limits.grow).not.toHaveBeenCalled();
      expect(options.refreshDaily).not.toHaveBeenCalled();
    });

    it.each([
      ['a card that left the board', { ...card('b'), dueDate: '2026-12-20' }],
      ['a subtask, which has no place of its own', { ...card('b'), parentTaskId: 'a' }],
    ])('only counts the columns again for %s', async (_, saved) => {
      const { options, result } = setup({ ...twoDays, commitEdit: vi.fn().mockResolvedValue(saved) });
      await act(() => result.current.editInColumn('b', typed));

      expect(apiMoveTask).not.toHaveBeenCalled();
      expect(options.refreshDaily).toHaveBeenCalled();
    });
  });

  it('reorganizes from the whole range, not only the shown cards', async () => {
    const { options, result } = setup();
    await act(async () => result.current.organize());

    expect(fetchDaily).toHaveBeenCalledWith('2026-12-13', '2026-12-13');
    expect(options.setSections).toHaveBeenCalledWith(full);
    expect(options.reorg.startPreview).toHaveBeenCalledWith([{ date: '2026-12-13', label: 'Today', tasks: full[0].tasks }]);
  });
});
