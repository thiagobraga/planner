import { describe, it, expect } from 'vitest';
import { nextOrderValue } from '../order';

/**
 * Order values are gap-based (`index * 1000`), so an appended row has to clear
 * the largest one present. Counting rows produced small numbers that sorted
 * *between* existing ones, which is how a note typed at the bottom of Daily
 * appeared near the top of the day instead.
 */

const rows = (...orderValues: number[]) => orderValues.map((orderValue) => ({ orderValue }));

describe('nextOrderValue', () => {
  it('clears the largest value rather than the row count', () => {
    expect(nextOrderValue(rows(0, 0, 1000, 2000))).toBeGreaterThan(2000);
  });

  it('starts at zero for an empty list', () => {
    expect(nextOrderValue([])).toBe(0);
  });

  it('leaves a gap, so the next insert need not renumber', () => {
    expect(nextOrderValue(rows(1000)) - 1000).toBe(1000);
  });
});
