import { planNextOccurrence } from "../../engines/recurrenceEngine.js";
import type { RecurrenceRule } from "../../types/recurrence.js";
import { isValidIanaTimezone } from "../preferencesValidation.js";

const DEFAULT_MINUTES = 30;
const DAY_MINUTES = 1440;
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
/** The last day that every month has. */
const SHORTEST_MONTH = 28;

export interface CalendarItem {
  title: string;
  /** YYYY-MM-DD */
  dueDate: string;
  /** HH:MM on the wall clock of its zone. */
  dueTime: string | null;
  dueTimezone: string | null;
  durationMinutes: number | null;
  recurrenceRule: RecurrenceRule | null;
  isCompleted: boolean;
}

type Moment = { date: string } | { dateTime: string; timeZone: string };

/** All that Google receives about an item. */
export interface GoogleEvent {
  summary: string;
  start: Moment;
  end: Moment;
  recurrence: string[];
}

/** Wall-clock arithmetic: the zone plays no part. */
function addMinutes(date: string, time: string, minutes: number): string {
  return new Date(Date.parse(`${date}T${time}:00Z`) + minutes * 60_000).toISOString().slice(0, 19);
}

const compact = (value: string) => value.replace(/[-:]/g, "");

/** The last second of a local day, as the UTC time that UNTIL needs. */
function endOfDayUtc(date: string, timeZone: string): string {
  const wallClock = Date.parse(`${date}T23:59:59Z`);
  const offsetAt = (at: number) =>
    Date.parse(`${new Date(at).toLocaleString("sv-SE", { timeZone }).replace(" ", "T")}Z`) - at;
  const guess = wallClock - offsetAt(wallClock);
  return `${compact(new Date(wallClock - offsetAt(guess)).toISOString().slice(0, 19))}Z`;
}

/** Planner moves a day the month lacks to its last day. A plain BYMONTHDAY would skip that month. */
function monthDay(day: number): string[] {
  if (day <= SHORTEST_MONTH) return [`BYMONTHDAY=${day}`];
  const days = Array.from({ length: day - SHORTEST_MONTH + 1 }, (_, index) => SHORTEST_MONTH + index);
  return [`BYMONTHDAY=${days.join(",")}`, "BYSETPOS=-1"];
}

/** The day of the month a monthly or yearly rule falls on, with what it leaves open taken from the due date. */
function targetOf(rule: RecurrenceRule, dueDate: string): { year: number; month: number; day: number } {
  const [year, month, day] = dueDate.split("-").map(Number);
  return { year, month: rule.type === "yearly" ? rule.month ?? month : month, day: rule.dayOfMonth ?? day };
}

function frequency(rule: RecurrenceRule, dueDate: string): string[] {
  const { month, day } = targetOf(rule, dueDate);
  switch (rule.type) {
    case "daily":
      return [];
    case "weekly": {
      const days = [...(rule.weekdays ?? [])].sort((a, b) => a - b).map((weekday) => WEEKDAYS[weekday]);
      return days.length > 0 ? [`BYDAY=${days.join(",")}`, "WKST=SU"] : [];
    }
    case "monthly":
      return monthDay(day);
    case "yearly":
      return [`BYMONTH=${month}`, ...monthDay(day)];
  }
}

/**
 * An occurrence brought forward, such as day 10 done on day 5: Planner goes on
 * to the next period, but the rule would still add day 10 of this one.
 */
function repeatedInPeriod(rule: RecurrenceRule, dueDate: string): string | null {
  if (rule.type !== "monthly" && rule.type !== "yearly") return null;
  const { year, month, day } = targetOf(rule, dueDate);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const date = new Date(Date.UTC(year, month - 1, Math.min(day, lastDay))).toISOString().slice(0, 10);
  return date > dueDate ? date : null;
}

function recurrenceLines(item: CalendarItem, timeZone: string): string[] {
  const { recurrenceRule: rule, dueDate, dueTime } = item;
  // Counted from the completion, the later dates are not known yet.
  if (!rule || item.isCompleted || rule.fromCompletion) return [];
  if (!planNextOccurrence({ date: dueDate }, rule, dueDate)) return [];

  const parts = [`FREQ=${rule.type.toUpperCase()}`, `INTERVAL=${rule.interval}`, ...frequency(rule, dueDate)];
  if (rule.until) parts.push(`UNTIL=${dueTime ? endOfDayUtc(rule.until, timeZone) : compact(rule.until)}`);
  const lines = [`RRULE:${parts.join(";")}`];

  const repeated = repeatedInPeriod(rule, dueDate);
  if (repeated) {
    lines.push(dueTime
      ? `EXDATE;TZID=${timeZone}:${compact(repeated)}T${compact(dueTime)}00`
      : `EXDATE;VALUE=DATE:${compact(repeated)}`);
  }
  return lines;
}

/** Tasks store any text as their zone. Intl also takes offsets such as "-03:00", which are not zone names. */
export function hasOwnTimeZone(dueTimezone: string | null): dueTimezone is string {
  return dueTimezone !== null && /^[A-Za-z]/.test(dueTimezone) && isValidIanaTimezone(dueTimezone);
}

export function toGoogleEvent(item: CalendarItem, userTimeZone: string): GoogleEvent {
  const { dueDate, dueTime, dueTimezone } = item;
  const timeZone = hasOwnTimeZone(dueTimezone) ? dueTimezone : userTimeZone;
  const recurrence = recurrenceLines(item, timeZone);
  if (!dueTime) {
    const nextDay = addMinutes(dueDate, "00:00", DAY_MINUTES).slice(0, 10);
    return { summary: item.title, start: { date: dueDate }, end: { date: nextDay }, recurrence };
  }
  const end = addMinutes(dueDate, dueTime, item.durationMinutes ?? DEFAULT_MINUTES);
  return {
    summary: item.title,
    start: { dateTime: `${dueDate}T${dueTime}:00`, timeZone },
    end: { dateTime: end, timeZone },
    recurrence,
  };
}
