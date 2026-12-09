import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCollectionSections } from '../useCollectionSections';
import type { StoreSection, Task } from '../../types/task';

describe('useCollectionSections', () => {
  it('keeps section task arrays stable when a drag provider rerenders', () => {
    const tasks = [
      { id: 'task-1', title: 'First' },
      { id: 'task-2', title: 'Second', sectionId: 'section-1' },
    ] as Task[];
    const sections = [{ id: 'section-1', name: 'Later', orderValue: 1000 }] as StoreSection[];
    const setTasks = vi.fn();
    const setSections = vi.fn();
    const invalidate = vi.fn().mockResolvedValue(undefined);
    const options = { id: 'collection-1', tasks, sections, setTasks, setSections, invalidate };

    const { result, rerender } = renderHook(() => useCollectionSections(options));
    const topLevelTasks = result.current.topLevelGroup.tasks;
    const sectionTasks = result.current.sectionGroups[0].tasks;

    rerender();

    expect(result.current.topLevelGroup.tasks).toBe(topLevelTasks);
    expect(result.current.sectionGroups[0].tasks).toBe(sectionTasks);
  });
});
