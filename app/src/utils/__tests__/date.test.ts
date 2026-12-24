import { describe, expect, it } from 'vitest';
import {
  buildMonthDays,
  weekdayColumnIndex,
  weekdayInitials,
  weekdayShortNames,
  getDetectedTimeZone,
  fmtISOInTimeZone,
  getTimeZoneOffsetMs,
  getMsUntilMidnight,
  formatWeekRangeNumeric,
  formatRangeLabel,
} from '../date';

describe('formatWeekRangeNumeric', () => {
  const start = new Date(2026, 9, 4);
  const end = new Date(2026, 9, 10);

  it('formats day/month with "à" for pt-BR', () => {
    expect(formatWeekRangeNumeric(start, end, 'pt-BR')).toBe('04/10 à 10/10/2026');
  });

  it('formats month/day with "to" for en', () => {
    expect(formatWeekRangeNumeric(start, end, 'en')).toBe('10/04 to 10/10/2026');
  });
});

describe('timezone & midnight date helpers', () => {
  it('getDetectedTimeZone returns a valid timezone string', () => {
    const tz = getDetectedTimeZone();
    expect(typeof tz).toBe('string');
    expect(tz.length).toBeGreaterThan(0);
  });

  it('fmtISOInTimeZone formats date according to target timezone', () => {
    const d = new Date('2026-07-26T23:30:00Z');
    expect(fmtISOInTimeZone(d, 'UTC')).toBe('2026-07-26');
    expect(fmtISOInTimeZone(d, 'Asia/Tokyo')).toBe('2026-07-27');

    const earlyUTC = new Date('2026-07-26T03:30:00Z');
    expect(fmtISOInTimeZone(earlyUTC, 'America/New_York')).toBe('2026-07-25');
  });

  it('getTimeZoneOffsetMs calculates exact offset for standard timezones', () => {
    const d = new Date('2026-07-26T12:00:00Z');
    expect(getTimeZoneOffsetMs(d, 'UTC')).toBe(0);
    expect(getTimeZoneOffsetMs(d, 'Asia/Tokyo')).toBe(9 * 3600 * 1000);
    expect(getTimeZoneOffsetMs(d, 'America/New_York')).toBe(-4 * 3600 * 1000);
  });

  it('getMsUntilMidnight calculates remaining milliseconds to next midnight', () => {
    const oneMinBeforeUtcMidnight = new Date('2026-07-26T23:59:00.000Z');
    expect(getMsUntilMidnight(oneMinBeforeUtcMidnight, 'UTC')).toBe(60000);

    const oneMinBeforeTokyoMidnight = new Date('2026-07-26T14:59:00.000Z');
    expect(getMsUntilMidnight(oneMinBeforeTokyoMidnight, 'Asia/Tokyo')).toBe(60000);

    const morningInNY = new Date('2026-07-26T14:59:00.000Z'); // 10:59 EDT
    const msToMidnightNY = 13 * 3600 * 1000 + 60 * 1000;
    expect(getMsUntilMidnight(morningInNY, 'America/New_York')).toBe(msToMidnightNY);
  });
});


describe('week start date helpers', () => {
  it('orders weekday labels from the configured first day', () => {
    expect(weekdayInitials('sunday')).toEqual(['S', 'M', 'T', 'W', 'T', 'F', 'S']);
    expect(weekdayInitials('monday')).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
    expect(weekdayShortNames('sunday')).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    expect(weekdayShortNames('monday')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  });

  it('returns Brazilian Portuguese weekday labels', () => {
    expect(weekdayInitials('sunday', 'pt-BR')).toEqual(['D', 'S', 'T', 'Q', 'Q', 'S', 'S']);
    expect(weekdayShortNames('monday', 'pt-BR')).toEqual(['seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.', 'dom.']);
  });

  it('maps JavaScript weekdays into the configured calendar columns', () => {
    expect(weekdayColumnIndex(0, 'sunday')).toBe(0);
    expect(weekdayColumnIndex(0, 'monday')).toBe(6);
    expect(weekdayColumnIndex(1, 'monday')).toBe(0);
  });

  it('builds month offsets without changing the represented dates', () => {
    const today = new Date(2026, 7, 31);
    const sundayFirst = buildMonthDays(2026, 7, today, 'sunday');
    const mondayFirst = buildMonthDays(2026, 7, today, 'monday');

    expect(sundayFirst[0]).toMatchObject({ iso: '2026-08-01', dayOfMonth: 1, dow: 6 });
    expect(mondayFirst[0]).toMatchObject({ iso: '2026-08-01', dayOfMonth: 1, dow: 5 });
    expect(mondayFirst.map((day) => day.iso)).toEqual(sundayFirst.map((day) => day.iso));
  });
});

describe('formatRangeLabel', () => {
  it('shows one day with its year', () => {
    expect(formatRangeLabel('2026-11-14', '2026-11-14', 'pt-BR')).toBe('14/11/2026');
    expect(formatRangeLabel('2026-11-14', '2026-11-14', 'en')).toBe('11/14/2026');
  });

  it('shows a span with the year on the end', () => {
    expect(formatRangeLabel('2026-11-13', '2026-11-15', 'pt-BR')).toBe('13/11 à 15/11/2026');
    expect(formatRangeLabel('2026-11-13', '2026-11-15', 'en')).toBe('11/13 to 11/15/2026');
  });

  it('shortens when compact', () => {
    expect(formatRangeLabel('2026-11-14', '2026-11-14', 'pt-BR', true)).toBe('14/11');
    expect(formatRangeLabel('2026-11-13', '2026-11-15', 'pt-BR', true)).toBe('13-15/11');
    expect(formatRangeLabel('2026-11-30', '2026-12-02', 'pt-BR', true)).toBe('30/11-02/12');
    expect(formatRangeLabel('2026-11-13', '2026-11-15', 'en', true)).toBe('11/13-15');
  });
});
