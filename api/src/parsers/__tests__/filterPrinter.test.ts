import { describe, it, expect } from 'vitest';
import { printFilter } from '../filterPrinter.js';

describe('filterPrinter', () => {
  it('quotes operators and escapes line breaks in status names', () => {
    expect(printFilter({ type: 'status', name: 'QA&Review' })).toBe('status:"QA&Review"');
    expect(printFilter({ type: 'status', name: 'QA\r\nReview\u2028Next' })).toBe('status:"QA\\r\\nReview\\u2028Next"');
  });
});
