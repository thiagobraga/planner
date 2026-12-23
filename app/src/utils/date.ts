// Local-time ISO date (YYYY-MM-DD). Deliberately not toISOString(), which would
// shift the date across the UTC boundary for anyone west of Greenwich.
export function fmtISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDetectedTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function fmtISOInTimeZone(d: Date = new Date(), timeZone?: string): string {
  const tz = timeZone || getDetectedTimeZone();
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    return `${y}-${m}-${day}`;
  } catch {
    return fmtISO(d);
  }
}

export function getTimeZoneOffsetMs(d: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      fractionalSecondDigits: 3,
      hourCycle: 'h23',
    }).formatToParts(d);

    let y = 0, m = 0, day = 0, h = 0, min = 0, s = 0, ms = 0;
    for (const p of parts) {
      if (p.type === 'year') y = parseInt(p.value, 10);
      else if (p.type === 'month') m = parseInt(p.value, 10);
      else if (p.type === 'day') day = parseInt(p.value, 10);
      else if (p.type === 'hour') h = parseInt(p.value, 10);
      else if (p.type === 'minute') min = parseInt(p.value, 10);
      else if (p.type === 'second') s = parseInt(p.value, 10);
      else if (p.type === 'fractionalSecond') ms = parseInt(p.value.padEnd(3, '0').slice(0, 3), 10);
    }
    const localUtcAsMs = Date.UTC(y, m - 1, day, h, min, s, ms);
    return localUtcAsMs - d.getTime();
  } catch {
    return -d.getTimezoneOffset() * 60 * 1000;
  }
}

export function getMsUntilMidnight(now: Date = new Date(), timeZone?: string): number {
  const tz = timeZone || getDetectedTimeZone();
  const todayISO = fmtISOInTimeZone(now, tz);
  const [y, m, d] = todayISO.split('-').map(Number);

  const nextDayUtcEstimate = Date.UTC(y, m - 1, d + 1, 0, 0, 0, 0);
  const offset = getTimeZoneOffsetMs(new Date(nextDayUtcEstimate), tz);
  let midnightTimestamp = nextDayUtcEstimate - offset;

  const offset2 = getTimeZoneOffsetMs(new Date(midnightTimestamp), tz);
  if (offset2 !== offset) {
    midnightTimestamp = nextDayUtcEstimate - offset2;
  }

  const ms = midnightTimestamp - now.getTime();
  return Math.max(0, ms);
}


export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

import type { MonthDay, ParsedDate, WeekDay, WeekStart } from '../types/utils';
import { naturalDatePatterns } from './naturalDatePatterns';

const SUNDAY_FIRST_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const MONDAY_FIRST_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const SUNDAY_FIRST_SHORT_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONDAY_FIRST_SHORT_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const SUNDAY_FIRST_PT_BR_INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;
const MONDAY_FIRST_PT_BR_INITIALS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] as const;
const SUNDAY_FIRST_PT_BR_SHORT_NAMES = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'] as const;
const MONDAY_FIRST_PT_BR_SHORT_NAMES = ['seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.', 'dom.'] as const;

export function weekdayInitials(weekStart: WeekStart, locale: 'en' | 'pt-BR' = 'en'): readonly string[] {
  if (locale === 'pt-BR') {
    return weekStart === 'monday' ? MONDAY_FIRST_PT_BR_INITIALS : SUNDAY_FIRST_PT_BR_INITIALS;
  }
  return weekStart === 'monday' ? MONDAY_FIRST_INITIALS : SUNDAY_FIRST_INITIALS;
}

export function weekdayShortNames(weekStart: WeekStart, locale: 'en' | 'pt-BR' = 'en'): readonly string[] {
  if (locale === 'pt-BR') {
    return weekStart === 'monday' ? MONDAY_FIRST_PT_BR_SHORT_NAMES : SUNDAY_FIRST_PT_BR_SHORT_NAMES;
  }
  return weekStart === 'monday' ? MONDAY_FIRST_SHORT_NAMES : SUNDAY_FIRST_SHORT_NAMES;
}

export function weekdayColumnIndex(dayOfWeek: number, weekStart: WeekStart): number {
  return weekStart === 'monday' ? (dayOfWeek + 6) % 7 : dayOfWeek;
}

export function startOfWeek(date: Date, weekStart: WeekStart): Date {
  const d = startOfDay(date);
  d.setDate(d.getDate() - weekdayColumnIndex(d.getDay(), weekStart));
  return d;
}

export function shiftWeek(date: Date, deltaWeeks: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + deltaWeeks * 7);
  return d;
}

export function buildWeekDays(
  anchor: Date,
  today: Date,
  weekStart: WeekStart = 'sunday',
): WeekDay[] {
  const start = startOfWeek(anchor, weekStart);
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    return {
      iso: fmtISO(date),
      dayOfMonth: date.getDate(),
      weekday: date.getDay(),
      future: date.getTime() > today.getTime(),
    };
  });
}

export function formatWeekRangeLabel(start: Date, end: Date, locale: 'en' | 'pt-BR' = 'en'): string {
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const dayFmt = new Intl.DateTimeFormat(locale, { day: 'numeric' });
  const monthDayFmt = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' });
  const startLabel = monthDayFmt.format(start);
  const endLabel = sameMonth ? dayFmt.format(end) : monthDayFmt.format(end);
  return `${startLabel} - ${endLabel}, ${end.getFullYear()}`;
}

export function formatWeekRangeNumeric(start: Date, end: Date, locale: 'en' | 'pt-BR' = 'en'): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const short = (d: Date) => (locale === 'pt-BR' ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}` : `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`);
  return `${short(start)} ${locale === 'pt-BR' ? 'à' : 'to'} ${short(end)}/${end.getFullYear()}`;
}

export function buildMonthDays(
  year: number,
  month: number,
  today: Date,
  weekStart: WeekStart = 'sunday',
): MonthDay[] {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: daysInMonth }, (_, i) => {
    const date = new Date(year, month, i + 1);
    return {
      iso: fmtISO(date),
      dayOfMonth: i + 1,
      dow: weekdayColumnIndex(date.getDay(), weekStart),
      future: date.getTime() > today.getTime(),
    };
  });
}

export function parseNaturalDate(input: string, locale: 'en' | 'pt-BR' = 'en'): ParsedDate | null {
  const lower = input.toLocaleLowerCase(locale);

  for (const { re, resolve, recurrence } of naturalDatePatterns(locale, new Date())) {
    const m = lower.match(re);
    const date = m && resolve(m);
    if (m && date) {
      const recRule = recurrence?.(m);
      return {
        text: m[0],
        preview: new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric' }).format(date)
          + (recRule ? ` (${locale === 'pt-BR' ? 'Recorrente' : 'Recurring'})` : ''),
        isoDate: fmtISO(date),
        recurrenceRule: recRule,
      };
    }
  }
  return null;
}

export function extractNaturalDate(
  input: string,
  fallbackDueDate?: string,
  locale: 'en' | 'pt-BR' = 'en',
): { title: string; dueDate?: string; recurrenceRule?: object | null } {
  const parsed = parseNaturalDate(input, locale);
  if (!parsed) {
    return { title: input, dueDate: fallbackDueDate };
  }
  const start = input.toLocaleLowerCase(locale).indexOf(parsed.text.toLocaleLowerCase(locale));
  const stripped = `${input.slice(0, start)} ${input.slice(start + parsed.text.length)}`.replace(/\s+/g, ' ').trim();
  return {
    title: stripped || input,
    dueDate: parsed.isoDate,
    recurrenceRule: parsed.recurrenceRule,
  };
}

/** Label for the date navigator: one day or a span, numeric, optionally compact for a tight toolbar. */
export function formatRangeLabel(from: string, to: string, locale: 'en' | 'pt-BR' = 'en', compact = false): string {
  const [fy, fm, fd] = from.split('-');
  const [ty, tm, td] = to.split('-');
  const pt = locale === 'pt-BR';
  const short = (m: string, d: string) => (pt ? `${d}/${m}` : `${m}/${d}`);
  if (from === to) return compact ? short(fm, fd) : `${short(fm, fd)}/${fy}`;
  if (compact) {
    if (fm !== tm || fy !== ty) return `${short(fm, fd)}-${short(tm, td)}`;
    return pt ? `${fd}-${td}/${fm}` : `${fm}/${fd}-${td}`;
  }
  return `${short(fm, fd)} ${pt ? 'à' : 'to'} ${short(tm, td)}/${ty}`;
}
