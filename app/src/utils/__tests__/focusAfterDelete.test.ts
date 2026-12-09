import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusAfterDelete } from '../focusAfterDelete';

const rows = (...ids: string[]) => {
  document.body.innerHTML = ids.map((id) => `<div tabindex="0" data-task-id="${id}"></div>`).join('');
};

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('focusAfterDelete', () => {
  it('focuses the previous rendered row, ignoring rows hidden by collapsing', () => {
    vi.useFakeTimers();
    rows('parent', 'next', 'doomed', 'last');
    focusAfterDelete('doomed');
    rows('parent', 'next', 'last');

    vi.runAllTimers();

    expect(document.activeElement?.getAttribute('data-task-id')).toBe('next');
  });

  it('focuses the first row when the top one is deleted', () => {
    vi.useFakeTimers();
    rows('doomed', 'last');
    focusAfterDelete('doomed');
    rows('last');

    vi.runAllTimers();

    expect(document.activeElement?.getAttribute('data-task-id')).toBe('last');
  });
});
