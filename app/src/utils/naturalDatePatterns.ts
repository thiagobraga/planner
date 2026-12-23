import type { Locale } from '../types/i18n';
import type { RecurrenceRule } from '../types/task';

export interface NaturalDatePattern {
  re: RegExp;
  resolve: (m: RegExpMatchArray) => Date | null;
  recurrence?: (m: RegExpMatchArray) => RecurrenceRule;
}

const WEEKDAY_NAMES: Record<Locale, string[]> = {
  en: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
  'pt-BR': ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'],
};

const WEEKDAY_SOURCE: Record<Locale, string> = {
  en: '(monday|tuesday|wednesday|thursday|friday|saturday|sunday)',
  'pt-BR': '(domingo|segunda(?:-feira)?|terça(?:-feira)?|terca(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|sábado|sabado)',
};

const SHORT_WEEKDAY_SOURCE: Record<Locale, string> = {
  en: '(sun|mon|tue|wed|thu|fri|sat)',
  // "ter" is also the verb "to have": "até ter resposta" sets no deadline.
  'pt-BR': '(dom|seg|ter(?!\\s+\\p{L})|qua|qui|sex|sáb|sab)',
};

function weekdayIndex(value: string, locale: Locale): number {
  const prefix = value.toLocaleLowerCase(locale).slice(0, 3).replace('sab', 'sáb');
  return WEEKDAY_NAMES[locale].findIndex((name) => name.startsWith(prefix));
}

function daysAfter(today: Date, days: number): Date {
  const d = new Date(today);
  d.setDate(d.getDate() + days);
  return d;
}

function daysUntilWeekday(today: Date, target: number): number {
  return (target + 7 - today.getDay()) % 7;
}

function nextMonthDay(today: Date, day: number): Date | null {
  if (day < 1 || day > 31) return null;
  const clampTo = (monthOffset: number) => {
    const daysInMonth = new Date(today.getFullYear(), today.getMonth() + monthOffset + 1, 0).getDate();
    return new Date(today.getFullYear(), today.getMonth() + monthOffset, Math.min(day, daysInMonth));
  };
  const thisMonth = clampTo(0);
  return thisMonth.getDate() >= today.getDate() ? thisMonth : clampTo(1);
}

/** Date and repeat phrases, most specific first: a caller that stops at the first match relies on the order. */
export function naturalDatePatterns(locale: Locale, today: Date): NaturalDatePattern[] {
  const pt = locale === 'pt-BR';
  const weekday = WEEKDAY_SOURCE[locale];
  const upcomingWeekday = (m: RegExpMatchArray) =>
    daysAfter(today, daysUntilWeekday(today, weekdayIndex(m[1], locale)) || 7);

  return [
    // Before the plain "todo dia" (daily) pattern, which also matches the
    // start of "todo dia 15" and would leave the day number in the title.
    ...(pt
      ? [
          {
            re: /\btodo dia (\d{1,2})\b/u,
            resolve: (m: RegExpMatchArray) => nextMonthDay(today, parseInt(m[1], 10)),
            recurrence: (m: RegExpMatchArray): RecurrenceRule => ({ type: 'monthly', interval: 1, dayOfMonth: parseInt(m[1], 10) }),
          },
        ]
      : []),
    {
      re: pt ? /(?:\btodo dia\b|\btodos os dias\b)/u : /\bevery day\b/u,
      resolve: () => today,
      recurrence: () => ({ type: 'daily', interval: 1 }),
    },
    {
      re: pt ? /\btoda semana\b/u : /\bevery week\b/u,
      resolve: () => today,
      recurrence: () => ({ type: 'weekly', interval: 1 }),
    },
    {
      re: pt ? /\btodo (?:mês|mes)\b/u : /\bevery month\b/u,
      resolve: () => today,
      recurrence: () => ({ type: 'monthly', interval: 1 }),
    },
    {
      re: new RegExp(pt ? `\\btod[oa] ${weekday}` : `\\bevery ${weekday}`, 'u'),
      resolve: (m) => daysAfter(today, daysUntilWeekday(today, weekdayIndex(m[1], locale))),
      recurrence: (m) => ({ type: 'weekly', interval: 1, weekdays: [weekdayIndex(m[1], locale)] }),
    },
    { re: pt ? /\bhoje\b/u : /\btoday\b/u, resolve: () => today },
    { re: pt ? /\b(?:amanhã|amanha)/u : /\btomorrow\b/u, resolve: () => daysAfter(today, 1) },
    { re: pt ? /\bontem\b/u : /\byesterday\b/u, resolve: () => daysAfter(today, -1) },
    { re: new RegExp(pt ? `\\bpr[oó]xim[oa] ${weekday}` : `\\bnext ${weekday}`, 'u'), resolve: upcomingWeekday },
    { re: new RegExp(`\\b${weekday}`, 'u'), resolve: upcomingWeekday },
    {
      re: pt ? /\bem (\d+) dias?\b/u : /\bin (\d+) days?\b/u,
      resolve: (m) => daysAfter(today, parseInt(m[1], 10)),
    },
    { re: pt ? /\bpr[oó]xima semana\b/u : /\bnext week\b/u, resolve: () => daysAfter(today, 7) },
  ];
}

/** "fri", "sex": too ambiguous on their own, so only a deadline keyword introduces them. */
export function shortWeekdayPattern(locale: Locale, today: Date): NaturalDatePattern {
  return {
    re: new RegExp(`\\b${SHORT_WEEKDAY_SOURCE[locale]}`, 'u'),
    resolve: (m) => daysAfter(today, daysUntilWeekday(today, weekdayIndex(m[1], locale)) || 7),
  };
}
