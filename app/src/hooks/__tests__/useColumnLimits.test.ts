import { describe, it, expect } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useColumnLimits } from '../useColumnLimits';
import { viewPath } from '../../api/viewQuery';
import { buildColumns, withHidden } from '../../utils/boardColumns';
import type { ColumnGroupBy } from '../../types/columns';
import type { BuildColumnsInput } from '../../types/board';

describe('useColumnLimits', () => {
  const setup = () => renderHook(
    ({ boardKey, groupBy }: { boardKey: string; groupBy: ColumnGroupBy | null }) => useColumnLimits(boardKey, groupBy),
    { initialProps: { boardKey: 'a:section', groupBy: 'section' as ColumnGroupBy | null } },
  );

  it('adds a page per Load more and one card per grow', () => {
    const { result } = setup();
    act(() => result.current.loadMore('section:none'));
    act(() => result.current.grow('section:none'));
    act(() => result.current.grow('section:s1'));
    expect(result.current.query).toEqual({ groupBy: 'section', limits: { 'section:none': 21, 'section:s1': 11 } });
  });

  it('starts over on another board, and asks for nothing outside columns', () => {
    const { result, rerender } = setup();
    act(() => result.current.loadMore('section:none'));

    rerender({ boardKey: 'b:section', groupBy: 'section' });
    expect(result.current.query?.limits).toEqual({});
    rerender({ boardKey: 'a:section', groupBy: 'section' });
    expect(result.current.query?.limits).toEqual({});
    rerender({ boardKey: 'a:section', groupBy: null });
    expect(result.current.query).toBeUndefined();
  });
});

describe('viewPath', () => {
  it('leaves a path without options alone and encodes columns and limits', () => {
    expect(viewPath('/views/inbox', { includeCompleted: false })).toBe('/views/inbox');
    const url = new URL(viewPath('/views/inbox', {
      includeCompleted: true,
      columns: { groupBy: 'status', limits: { 'status:s1': 20, 'status:s2': 11 } },
    }), 'https://planner.test');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      include_completed: 'true', columns: 'status', limits: 'status:s1=20,status:s2=11',
    });
  });
});

describe('withHidden', () => {
  const input = (ids: string[]): BuildColumnsInput => ({
    groupBy: 'priority',
    tasks: ids.map((id, index) => ({
      id, title: id, priority: 1, collectionId: 'c', isCompleted: false, orderValue: index, depth: 0,
    })) as BuildColumnsInput['tasks'],
    statuses: [],
    completionStatusId: null,
    sections: [],
    boardOrder: { status: {}, priority: {} },
    noSectionTitle: 'No section',
    priorityTitle: (priority) => `P${priority}`,
  });

  it('keeps the hidden count while cards move on screen', () => {
    const sent = buildColumns(input(['a', 'b']));
    const afterDragOut = buildColumns(input(['a']));
    const [first] = withHidden(afterDragOut, sent, { 'priority:1': 12 });
    expect(first.hidden).toBe(10);
    expect(withHidden(sent, sent)[0]).not.toHaveProperty('hidden');
  });
});
