import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { planNextOccurrence } from "../../../engines/recurrenceEngine.js";
import type { RecurrenceRule } from "../../../types/recurrence.js";
import { toGoogleEvent, type CalendarItem } from "../mapping.js";

const ZONE = "America/Sao_Paulo";
const DAY_MS = 86_400_000;
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

const item = (over: Partial<CalendarItem> = {}): CalendarItem => ({
  title: "Dentist", dueDate: "2027-01-05", dueTime: null, dueTimezone: null,
  durationMinutes: null, recurrenceRule: null, isCompleted: false, ...over,
});

const recurrence = (rule: RecurrenceRule, over: Partial<CalendarItem> = {}) =>
  toGoogleEvent(item({ recurrenceRule: rule, ...over }), ZONE).recurrence;

describe("dates and times", () => {
  it("makes an item without a time last the whole day", () => {
    expect(toGoogleEvent(item({ dueDate: "2027-12-31", durationMinutes: 45 }), ZONE)).toEqual({
      summary: "Dentist", start: { date: "2027-12-31" }, end: { date: "2028-01-01" }, recurrence: [],
    });
  });

  it("gives a timed item 30 minutes in the user's zone when it has neither", () => {
    expect(toGoogleEvent(item({ dueTime: "09:00" }), ZONE)).toEqual({
      summary: "Dentist",
      start: { dateTime: "2027-01-05T09:00:00", timeZone: ZONE },
      end: { dateTime: "2027-01-05T09:30:00", timeZone: ZONE },
      recurrence: [],
    });
  });

  it("ends an event that passes midnight on the next day", () => {
    const { end } = toGoogleEvent(item({ dueDate: "2028-02-28", dueTime: "23:30", durationMinutes: 90 }), ZONE);
    expect(end).toEqual({ dateTime: "2028-02-29T01:00:00", timeZone: ZONE });
  });

  it("allows an event of a full day", () => {
    const { end } = toGoogleEvent(item({ dueTime: "08:00", durationMinutes: 1440 }), ZONE);
    expect(end).toEqual({ dateTime: "2027-01-06T08:00:00", timeZone: ZONE });
  });

  it.each([
    ["its own zone", "Europe/Lisbon", "Europe/Lisbon"],
    ["the user's zone when its own does not exist", "Mars/Olympus", ZONE],
    ["the user's zone when its own is only an offset", "+05:00", ZONE],
  ])("uses %s", (_case, dueTimezone, expected) => {
    const { start } = toGoogleEvent(item({ dueTime: "09:00", dueTimezone }), ZONE);
    expect(start).toEqual({ dateTime: "2027-01-05T09:00:00", timeZone: expected });
  });
});

describe("repeat rules", () => {
  it.each<[string, RecurrenceRule, string[]]>([
    ["every 3 days", { type: "daily", interval: 3 }, ["RRULE:FREQ=DAILY;INTERVAL=3"]],
    ["every week", { type: "weekly", interval: 1 }, ["RRULE:FREQ=WEEKLY;INTERVAL=1"]],
    [
      "every 2 weeks on listed days, in weeks that start on Sunday",
      { type: "weekly", interval: 2, weekdays: [4, 0, 2] },
      ["RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=SU,TU,TH;WKST=SU"],
    ],
    ["every month on the due day", { type: "monthly", interval: 1 }, ["RRULE:FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=5"]],
    ["every year", { type: "yearly", interval: 1 }, ["RRULE:FREQ=YEARLY;INTERVAL=1;BYMONTH=1;BYMONTHDAY=5"]],
  ])("sends %s", (_case, rule, expected) => {
    expect(recurrence(rule)).toEqual(expected);
  });

  it.each([
    [31, "BYMONTHDAY=28,29,30,31;BYSETPOS=-1"],
    [30, "BYMONTHDAY=28,29,30;BYSETPOS=-1"],
    [29, "BYMONTHDAY=28,29;BYSETPOS=-1"],
    [28, "BYMONTHDAY=28"],
  ])("moves day %i to the last day of a short month", (day, expected) => {
    const lines = recurrence({ type: "monthly", interval: 1 }, { dueDate: `2027-01-${day}` });
    expect(lines).toEqual([`RRULE:FREQ=MONTHLY;INTERVAL=1;${expected}`]);
  });

  it("moves 29 February to the 28th in other years", () => {
    expect(recurrence({ type: "yearly", interval: 1 }, { dueDate: "2028-02-29" }))
      .toEqual(["RRULE:FREQ=YEARLY;INTERVAL=1;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1"]);
  });

  it("leaves out the day the rule would add right after an occurrence that was brought forward", () => {
    const rule: RecurrenceRule = { type: "monthly", interval: 1, dayOfMonth: 10 };
    expect(recurrence(rule)[1]).toBe("EXDATE;VALUE=DATE:20270110");
    expect(recurrence(rule, { dueTime: "09:00" })[1]).toBe(`EXDATE;TZID=${ZONE}:20270110T090000`);
  });

  it("ends an all-day series on a date and a timed one at the end of that day in UTC", () => {
    const rule: RecurrenceRule = { type: "daily", interval: 1, until: "2027-07-10" };
    expect(recurrence(rule)).toEqual(["RRULE:FREQ=DAILY;INTERVAL=1;UNTIL=20270710"]);
    expect(recurrence(rule, { dueTime: "23:30" })).toEqual(["RRULE:FREQ=DAILY;INTERVAL=1;UNTIL=20270711T025959Z"]);
    expect(recurrence(rule, { dueTime: "09:00", dueTimezone: "Europe/Lisbon" }))
      .toEqual(["RRULE:FREQ=DAILY;INTERVAL=1;UNTIL=20270710T225959Z"]);
  });

  it.each<[string, RecurrenceRule, Partial<CalendarItem>]>([
    ["the next date depends on when it is completed", { type: "daily", interval: 1, fromCompletion: true }, {}],
    ["it is completed", { type: "daily", interval: 1 }, { isCompleted: true }],
    ["the rule has no occurrence left", { type: "daily", interval: 7, until: "2027-01-08" }, {}],
    ["the rule ended before the due date", { type: "daily", interval: 1, until: "2026-12-01" }, {}],
  ])("sends a single event when %s", (_case, rule, over) => {
    expect(recurrence(rule, over)).toEqual([]);
  });
});

const toDay = (compact: string) => Date.parse(`${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`) / DAY_MS;
const dayText = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/**
 * All-day occurrences up to `last`, read day by day from RFC 5545. The first
 * day always counts, as it does in Google Calendar.
 */
function expand(startDate: string, [rrule, exdate]: string[], last: number): string[] {
  const parts = Object.fromEntries(rrule.replace("RRULE:", "").split(";").map((part) => part.split("=")));
  const start = Date.parse(startDate) / DAY_MS;
  const interval = Number(parts.INTERVAL);
  const weekStart = WEEKDAYS.indexOf(parts.WKST ?? "MO");
  const weekOf = (day: number) => Math.floor((day + 4 - weekStart) / 7);
  const until = parts.UNTIL ? toDay(parts.UNTIL) : Infinity;
  const excluded = exdate ? toDay(exdate.split(":")[1]) : null;
  const from = new Date(startDate);

  const inMonth = (date: Date) => {
    const length = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    const days = parts.BYMONTHDAY.split(",").map(Number).filter((day: number) => day <= length);
    return (parts.BYSETPOS === "-1" ? days.slice(-1) : days).includes(date.getUTCDate());
  };
  const matches = (day: number): boolean => {
    const date = new Date(day * DAY_MS);
    const years = date.getUTCFullYear() - from.getUTCFullYear();
    switch (parts.FREQ) {
      case "DAILY": return (day - start) % interval === 0;
      case "WEEKLY": {
        const days = parts.BYDAY ? parts.BYDAY.split(",") : [WEEKDAYS[from.getUTCDay()]];
        return (weekOf(day) - weekOf(start)) % interval === 0 && days.includes(WEEKDAYS[date.getUTCDay()]);
      }
      case "MONTHLY": return (years * 12 + date.getUTCMonth() - from.getUTCMonth()) % interval === 0 && inMonth(date);
      default: return years % interval === 0 && date.getUTCMonth() + 1 === Number(parts.BYMONTH) && inMonth(date);
    }
  };

  const days = [startDate];
  for (let day = start + 1; day <= Math.min(last, until); day++) {
    if (day !== excluded && matches(day)) days.push(dayText(day));
  }
  return days;
}

/** The dates Planner gives the item when each occurrence is completed in turn. */
function plannerDates(startDate: string, rule: RecurrenceRule, last: number): string[] {
  const [, month, dayOfMonth] = startDate.split("-").map(Number);
  // Without a day, Planner forgets the 31st after the first short month. The series keeps it.
  const fixed = rule.type === "monthly" || rule.type === "yearly" ? { month, dayOfMonth, ...rule } : rule;
  const dates = [startDate];
  for (;;) {
    const next = planNextOccurrence({ date: dates[dates.length - 1] }, fixed, startDate);
    if (!next || Date.parse(String(next.date)) / DAY_MS > last) return dates;
    dates.push(String(next.date));
  }
}

const optional = <T>(key: string, value: fc.Arbitrary<T>) => fc.option(value.map((v) => ({ [key]: v })), { nil: {} });

const HORIZON_YEARS = { daily: 1, weekly: 1, monthly: 5, yearly: 12 } as const;

describe.each(["daily", "weekly", "monthly", "yearly"] as const)("a %s rule", (type) => {
  it("gives the same dates in Google as in Planner", async () => {
    const rules = fc.tuple(
      fc.integer({ min: 1, max: 6 }),
      optional("weekdays", fc.uniqueArray(fc.integer({ min: 0, max: 6 }))),
      optional("dayOfMonth", fc.integer({ min: 1, max: 31 })),
      optional("month", fc.integer({ min: 1, max: 12 })),
      optional("until", fc.integer({ min: 0, max: 900 })),
    );
    const startDays = fc.integer({ min: Date.UTC(2027, 0, 1) / DAY_MS, max: Date.UTC(2032, 11, 31) / DAY_MS });

    await fc.assert(fc.property(startDays, rules, (start, [interval, ...options]) => {
      const { until, ...rest } = Object.assign({}, ...options);
      const rule: RecurrenceRule = { type, interval, ...rest, ...(until !== undefined && { until: dayText(start + until) }) };
      const last = start + HORIZON_YEARS[type] * 366;
      const dueDate = dayText(start);
      const lines = recurrence(rule, { dueDate });

      expect(lines.length > 0 ? expand(dueDate, lines, last) : [dueDate]).toEqual(plannerDates(dueDate, rule, last));
    }), { numRuns: 300 });
  });
});
