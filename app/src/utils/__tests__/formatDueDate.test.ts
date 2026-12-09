import { expect, it } from 'vitest';
import { formatDueDate } from '../formatDueDate';

const year = new Date().getFullYear();

it('defaults to unpadded day/month in Portuguese and uses two digits for other years', () => {
  expect(formatDueDate(`${year}-11-10`, 'pt-BR')).toBe('10/11');
  expect(formatDueDate(`${year + 1}-01-08T00:00:00Z`, 'pt-BR')).toBe(`8/1/${String(year + 1).slice(-2)}`);
});

it('uses month/day in English and supports dates with month names', () => {
  expect(formatDueDate(`${year}-01-08`, 'en')).toBe('1/8');
  expect(formatDueDate(`${year}-01-08`, 'en', 'text')).toBe('Jan 8');
});
