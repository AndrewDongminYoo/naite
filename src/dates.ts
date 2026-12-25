/** Calendar arithmetic on plain year/month/day numbers. No time zones are involved. */

export const MS_PER_DAY = 86_400_000;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

/** Zero-based day of the year: January 1 is 0. */
export function dayOfYear(year: number, month: number, day: number): number {
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / MS_PER_DAY);
}

export type CalendarDay = { year: number; month: number; day: number; iso: string };

export function dayFromIndex(year: number, index: number): CalendarDay {
  const date = new Date(Date.UTC(year, 0, 1) + index * MS_PER_DAY);
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  return { year: date.getUTCFullYear(), month, day, iso: isoDate(date.getUTCFullYear(), month, day) };
}

export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Monday is 0, Sunday is 6. */
export function weekdayIndex(year: number, month: number, day: number): number {
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

/** A week is seven days counted from January 1, so week 0 always starts the year. */
export function weekOfDay(dayIndex: number): number {
  return Math.floor(dayIndex / 7);
}

export type WallClock = { year: number; month: number; day: number; hour: number; minute: number; second: number };

/**
 * Read the wall-clock fields from an ISO 8601 stamp without converting the zone.
 * Git records the author's own offset, so these are the hours the author lived through.
 */
export function parseWallClock(stamp: string): WallClock | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(stamp);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6] ?? 0),
  };
}
