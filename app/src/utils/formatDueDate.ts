import type { DateDisplayFormat } from '../types/api';

export function formatDueDate(value: string, locale: 'en' | 'pt-BR', format: DateDisplayFormat = 'numeric'): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return value;

  const [, year, month, day] = match;
  const showYear = Number(year) !== new Date().getFullYear();
  if (format === 'numeric') {
    const parts = locale === 'pt-BR' ? [Number(day), Number(month)] : [Number(month), Number(day)];
    return `${parts.join('/')}${showYear ? `/${year.slice(-2)}` : ''}`;
  }

  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return date.toLocaleDateString(locale, {
    month: 'short',
    day: 'numeric',
    ...(showYear ? { year: 'numeric' } : {}),
  });
}
