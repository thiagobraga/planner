import { fmtISO, startOfDay } from './date';
import type { DateDisplayFormat } from '../types/api';
import type { DateQuickOption, WeekStart } from '../types/utils';

function plusDays(d: Date, n: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + n);
  return next;
}

/** The one-tap dates offered above the calendar, resolved against `today`. */
export function dateQuickOptions(today: Date, weekStart: WeekStart): DateQuickOption[] {
  const base = startOfDay(today);
  const dow = base.getDay();
  const startDow = weekStart === 'monday' ? 1 : 0;
  const untilSaturday = (6 - dow + 7) % 7;
  const untilWeekStart = (startDow - dow + 7) % 7 || 7;

  return [
    { key: 'today', date: fmtISO(base) },
    { key: 'tomorrow', date: fmtISO(plusDays(base, 1)) },
    { key: 'weekend', date: fmtISO(plusDays(base, untilSaturday)) },
    { key: 'nextWeek', date: fmtISO(plusDays(base, untilWeekStart)) },
  ];
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const clean = (part: string) => part.replace('.', '');
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const pad = (n: number) => String(n).padStart(2, '0');

/** "Qui 15/10" / "Thu 10/15" in the numeric display format, "Qui 15 out" / "Thu Oct 15" in text. */
export function formatShortDay(iso: string, locale: 'en' | 'pt-BR', format: DateDisplayFormat = 'numeric'): string {
  const date = parseISODate(iso);
  const weekday = capitalize(clean(new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date)));
  const [day, month] = [date.getDate(), date.getMonth() + 1];
  if (format === 'numeric') {
    return locale === 'pt-BR' ? `${weekday} ${pad(day)}/${pad(month)}` : `${weekday} ${pad(month)}/${pad(day)}`;
  }
  const monthName = clean(new Intl.DateTimeFormat(locale, { month: 'short' }).format(date));
  return locale === 'pt-BR' ? `${weekday} ${day} ${monthName}` : `${weekday} ${monthName} ${day}`;
}
