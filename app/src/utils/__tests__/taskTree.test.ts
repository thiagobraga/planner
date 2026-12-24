import { describe, it, expect } from 'vitest';
import { getParentCandidate } from '../taskTree';
import type { TreeNode } from '../../types/task';

// Build a flat list from [id, indent] pairs.
function list(...rows: Array<[string, number]>): TreeNode[] {
  return rows.map(([id, indent]) => ({ id, indent }));
}

describe('getParentCandidate', () => {
  it('returns null at the top level', () => {
    expect(getParentCandidate(list(['a', 0], ['b', 0]), 1, 0)).toBeNull();
  });

  it('finds the nearest preceding task one level shallower', () => {
    // a(0) / b(1) / c(0) - c indented to 1 → parent is a
    expect(getParentCandidate(list(['a', 0], ['b', 1], ['c', 0]), 2, 1)).toBe('a');
  });

  it('picks the immediate preceding sibling as parent', () => {
    expect(getParentCandidate(list(['a', 0], ['b', 0]), 1, 1)).toBe('a');
  });

  it('finds a grandparent for Shift+Tab promotion', () => {
    // a(0) / b(1) / c(2) - c promoted to 1 → parent is a (indent 0)
    expect(getParentCandidate(list(['a', 0], ['b', 1], ['c', 2]), 2, 1)).toBe('a');
  });
});
