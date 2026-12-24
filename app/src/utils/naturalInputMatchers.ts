import type { Locale } from '../types/i18n';
import type { NaturalInputContext, NaturalInputFields } from '../types/naturalInput';
import { collectionNameKey } from './collectionName';
import { fmtISO } from './date';
import { toLabelName } from './labelName';
import { naturalDatePatterns, shortWeekdayPattern, type NaturalDatePattern } from './naturalDatePatterns';

interface Reading {
  patch: Partial<NaturalInputFields>;
  /** Used only for fields no other span sets. */
  fallback?: Partial<NaturalInputFields>;
}

export interface Candidate extends Reading {
  start: number;
  end: number;
}

export type Matcher = (input: string, ctx: NaturalInputContext) => Candidate[];

// `\b` treats accented letters as word edges, and would find the "friday" in
// "@friday", "friday's" or "/friday".
const TOKEN_START = "(?<![\\p{L}\\p{M}\\p{N}_@#/.:'’\\-])";
const TOKEN_END = "(?![\\p{L}\\p{M}\\p{N}_]|[@#/.:'’\\-][\\p{L}\\p{N}])";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const LABEL_NAME = /^[a-zA-Z0-9_]{1,60}$/;
const MAX_COLLECTION_NAME_LENGTH = 120;
/** One word after its key, '#' or '@'. */
const TYPED_NAME = '[\\p{L}\\p{M}\\p{N}_][\\p{L}\\p{M}\\p{N}_\\-]*';
/** As in "PR #630", so not a name. */
const NUMBER_ONLY = /^[\p{N}-]+$/u;
const MAX_DURATION_MINUTES = 1440;

const DATE_PREPOSITION: Record<Locale, string> = { en: '(?:on\\s+)?', 'pt-BR': '(?:n[ao]\\s+)?' };
const DEADLINE_KEYWORD: Record<Locale, string> = { en: 'by|deadline', 'pt-BR': 'prazo|at[ée]' };
const DURATION_KEYWORD: Record<Locale, string> = { en: 'for', 'pt-BR': 'por' };
const COLLECTION_KEYWORD: Record<Locale, string> = { en: 'in', 'pt-BR': 'em' };
const TIME_SOURCES: Record<Locale, string[]> = {
  en: [
    '(?:at\\s+)?(?<hour>\\d{1,2})(?::(?<minute>\\d{2}))?\\s?(?<half>[ap])m',
    '(?:at\\s+)?(?<hour>\\d{1,2}):(?<minute>\\d{2})',
  ],
  'pt-BR': [
    '(?:às|as|à)\\s+(?<hour>\\d{1,2})h(?<minute>\\d{2})?',
    '(?:(?:às|as|à)\\s+)?(?<hour>\\d{1,2}):(?<minute>\\d{2})',
  ],
};

function scan(input: string, source: string, read: (m: RegExpExecArray) => Reading | null): Candidate[] {
  const tokens = input.matchAll(new RegExp(`${TOKEN_START}(?:${source})${TOKEN_END}`, 'giu'));
  return [...tokens].flatMap((m) => {
    const reading = read(m);
    return reading ? [{ ...reading, start: m.index, end: m.index + m[0].length }] : [];
  });
}

function resolveISO({ resolve }: NaturalDatePattern, m: RegExpExecArray): string | null {
  const date = resolve(m);
  const iso = date ? fmtISO(date) : '';
  return ISO_DATE.test(iso) ? iso : null;
}

function scanDates(input: string, locale: Locale, patterns: NaturalDatePattern[]): Candidate[] {
  return patterns.flatMap((pattern) =>
    scan(input, `${DATE_PREPOSITION[locale]}(?:${pattern.re.source})`, (m) => {
      const dueDate = resolveISO(pattern, m);
      return dueDate ? { patch: { dueDate } } : null;
    }),
  );
}

const plainDatePatterns = ({ locale, today }: NaturalInputContext) =>
  naturalDatePatterns(locale, today).filter(({ recurrence }) => !recurrence);

export const matchDate: Matcher = (input, ctx) => scanDates(input, ctx.locale, plainDatePatterns(ctx));

export const matchRepeat: Matcher = (input, { locale, today }) =>
  naturalDatePatterns(locale, today).flatMap((pattern) => {
    const { re, recurrence } = pattern;
    if (!recurrence) return [];
    return scan(input, re.source, (m) => {
      const dueDate = resolveISO(pattern, m);
      return dueDate ? { patch: { recurrenceRule: recurrence(m) }, fallback: { dueDate } } : null;
    });
  });

function toClock({ hour, minute = '00', half }: Record<string, string | undefined>): string | null {
  let hours = Number(hour);
  if (half) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (half.toLowerCase() === 'p' ? 12 : 0);
  }
  if (hours > 23 || Number(minute) > 59) return null;
  return `${String(hours).padStart(2, '0')}:${minute}`;
}

export const matchTime: Matcher = (input, { locale, today }) =>
  TIME_SOURCES[locale].flatMap((source) =>
    scan(input, source, (m) => {
      const dueTime = toClock(m.groups ?? {});
      return dueTime ? { patch: { dueTime }, fallback: { dueDate: fmtISO(today) } } : null;
    }),
  );

export const matchDuration: Matcher = (input, { locale }) =>
  scan(
    input,
    `${DURATION_KEYWORD[locale]}\\s+(?:(?<hours>\\d+)\\s?h(?:(?<rest>[0-5]\\d)(?:min)?)?|(?<minutes>\\d+)\\s?min)`,
    (m) => {
      const { hours = '0', rest = '0', minutes = '0' } = m.groups ?? {};
      const durationMinutes = Number(hours) * 60 + Number(rest) + Number(minutes);
      return durationMinutes >= 1 && durationMinutes <= MAX_DURATION_MINUTES ? { patch: { durationMinutes } } : null;
    },
  );

/** The longest candidate separated from `end` by spaces only. */
function nextTo(input: string, end: number, candidates: Candidate[]): Candidate | undefined {
  return candidates
    .filter(({ start }) => start > end && !input.slice(end, start).trim())
    .sort((a, b) => b.end - a.end)[0];
}

export const matchDeadline: Matcher = (input, ctx) => {
  const { locale, today } = ctx;
  const dates = scanDates(input, locale, [...plainDatePatterns(ctx), shortWeekdayPattern(locale, today)]);
  const times = matchTime(input, ctx);

  return scan(input, DEADLINE_KEYWORD[locale], () => ({ patch: {} })).flatMap((keyword) => {
    const date = nextTo(input, keyword.end, dates);
    const time = nextTo(input, (date ?? keyword).end, times);
    const last = time ?? date;
    if (!last) return [];
    const deadlineDate = date?.patch.dueDate ?? fmtISO(today);
    const deadlineTime = time?.patch.dueTime;
    return [{ start: keyword.start, end: last.end, patch: { deadlineDate, ...(deadlineTime && { deadlineTime }) } }];
  });
};

/** Where `name` ends if `input` spells it from `start`, ignoring case, accents and separators. */
function endOfName(input: string, start: number, name: string): number | null {
  let rest = collectionNameKey(name);
  let end = start;
  for (const char of input.slice(start)) {
    const key = collectionNameKey(char);
    if (!rest || !rest.startsWith(key)) return null;
    rest = rest.slice(key.length);
    end += char.length;
    if (!rest) return new RegExp(`^${TOKEN_END}`, 'u').test(input.slice(end)) ? end : null;
  }
  return null;
}

export const matchCollection: Matcher = (input, { locale, collectionNames }) => {
  const introducer = new RegExp(`${TOKEN_START}(?:@(?=\\S)|${COLLECTION_KEYWORD[locale]}\\s+)`, 'giu');
  return [...input.matchAll(introducer)].flatMap((m) =>
    collectionNames.flatMap((collectionName) => {
      const end = endOfName(input, m.index + m[0].length, collectionName);
      return end === null ? [] : [{ start: m.index, end, patch: { collectionName } }];
    }),
  );
};

/** A name no collection has. An archived one keeps its name taken, and takes no tasks. */
export const matchNewCollection: Matcher = (input, { archivedCollectionNames }) =>
  scan(input, `@(${TYPED_NAME})`, (m) => {
    const isArchived = archivedCollectionNames.some((name) => endOfName(input, m.index + 1, name) !== null);
    const isName = !isArchived && !NUMBER_ONLY.test(m[1]) && m[1].length <= MAX_COLLECTION_NAME_LENGTH;
    return isName ? { patch: { collectionName: m[1] } } : null;
  });

export const matchTag: Matcher = (input) =>
  scan(input, `#(${TYPED_NAME})`, (m) =>
    !NUMBER_ONLY.test(m[1]) && LABEL_NAME.test(toLabelName(m[1])) ? { patch: { tagNames: [m[1]] } } : null,
  );

const PRIORITIES: Record<string, 1 | 2 | 3> = { '!!!': 1, p1: 1, '!!': 2, p2: 2, '!': 3, p3: 3 };

export const matchPriority: Matcher = (input) =>
  scan(input, '(?<!\\S)(?:!{1,3}|p[1-3])(?!\\S)', (m) => ({ patch: { priority: PRIORITIES[m[0].toLowerCase()] } }));
