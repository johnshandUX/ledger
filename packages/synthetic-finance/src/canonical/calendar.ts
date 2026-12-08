import type { IsoDate, IsoDateTime } from "../domain/index.js";

export const PILOT_CALENDAR_VERSION = "england-wales-2019-2037-v1";
export const PILOT_CALENDAR_START_YEAR = 2019;
export const PILOT_CALENDAR_END_YEAR = 2037;

const exceptionalHolidays = new Set([
  "2022-06-02", "2022-06-03", "2022-09-19", "2023-05-08",
]);
const holidayCache = new Map<number, Set<string>>();

export function isEnglandWalesWorkingDay(date: IsoDate): boolean {
  assertSupportedDate(date);
  const day = utcDate(date).getUTCDay();
  return day !== 0 && day !== 6 && !bankHolidays(Number(date.slice(0, 4))).has(date);
}

export function nextEnglandWalesWorkingDay(date: IsoDate): IsoDate {
  let candidate = addIsoDays(date, 1);
  while (!isEnglandWalesWorkingDay(candidate)) candidate = addIsoDays(candidate, 1);
  return candidate;
}

export function adjustToNextWorkingDay(date: IsoDate): IsoDate {
  let candidate = date;
  while (!isEnglandWalesWorkingDay(candidate)) candidate = addIsoDays(candidate, 1);
  return candidate;
}

export function lastEnglandWalesWorkingDay(year: number, month: number): IsoDate {
  if (!Number.isInteger(year) || year < 100 || year > 9999) throw new RangeError("A four-digit Gregorian year is required.");
  const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  let candidate = last;
  while (!isEnglandWalesWorkingDay(candidate)) candidate = addIsoDays(candidate, -1);
  return candidate;
}

export function addIsoDays(date: IsoDate, days: number): IsoDate {
  const value = utcDate(date);
  value.setUTCDate(value.getUTCDate() + days);
  const result = value.toISOString().slice(0, 10);
  assertSupportedDate(result);
  return result;
}

export function addIsoMonths(date: IsoDate, months: number): IsoDate {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const result = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, lastDay))).toISOString().slice(0, 10);
  assertSupportedDate(result);
  return result;
}

export function enumerateIsoDates(from: IsoDate, to: IsoDate): readonly IsoDate[] {
  assertSupportedDate(from);
  assertSupportedDate(to);
  if (from > to) throw new RangeError("Date range must be ascending.");
  const values: string[] = [];
  let cursor = from;
  while (cursor <= to) {
    values.push(cursor);
    if (cursor === to) break;
    cursor = addIsoDays(cursor, 1);
  }
  return values;
}

/** Converts an unambiguous pilot business-hour local time into UTC. */
export function londonBusinessInstant(date: IsoDate, hour = 10, minute = 0): IsoDateTime {
  assertSupportedDate(date);
  if (!Number.isInteger(hour) || hour < 6 || hour > 20 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    throw new RangeError("Pilot booking times must be valid London business hours.");
  }
  const year = Number(date.slice(0, 4));
  const bst = date >= lastSunday(year, 3) && date < lastSunday(year, 10);
  const utcHour = hour - (bst ? 1 : 0);
  return `${date}T${String(utcHour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`;
}

export function assertSupportedDate(date: IsoDate): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || utcDate(date).toISOString().slice(0, 10) !== date) throw new RangeError("A valid ISO calendar date is required.");
}

// Outside the embedded calendar's original coverage, recurring rules are a
// deterministic demo approximation. No future exceptional holidays are assumed.
function bankHolidays(year: number): Set<string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;
  const holidays = new Set<string>();
  addSubstitutedFixedHoliday(holidays, year, 1, 1);
  const easterSunday = calculateEasterSunday(year);
  holidays.add(addUnchecked(easterSunday, -2));
  holidays.add(addUnchecked(easterSunday, 1));
  holidays.add(nthWeekday(year, 5, 1, 1));
  holidays.add(lastWeekday(year, 5, 1));
  holidays.add(lastWeekday(year, 8, 1));
  addChristmasSubstitutes(holidays, year);
  for (const date of exceptionalHolidays) if (date.startsWith(`${year}-`)) holidays.add(date);
  if (holidayCache.size >= 32) holidayCache.clear();
  holidayCache.set(year, holidays);
  return holidays;
}

function addSubstitutedFixedHoliday(holidays: Set<string>, year: number, month: number, day: number): void {
  const fixed = iso(year, month, day);
  const weekday = utcDate(fixed).getUTCDay();
  holidays.add(weekday === 6 ? addUnchecked(fixed, 2) : weekday === 0 ? addUnchecked(fixed, 1) : fixed);
}

function addChristmasSubstitutes(holidays: Set<string>, year: number): void {
  const christmas = iso(year, 12, 25);
  const boxing = iso(year, 12, 26);
  const christmasDay = utcDate(christmas).getUTCDay();
  const boxingDay = utcDate(boxing).getUTCDay();
  if (christmasDay === 6) { holidays.add(addUnchecked(christmas, 2)); holidays.add(addUnchecked(boxing, 2)); }
  else if (christmasDay === 0) { holidays.add(addUnchecked(christmas, 2)); holidays.add(addUnchecked(boxing, 2)); }
  else { holidays.add(christmas); holidays.add(boxingDay === 6 ? addUnchecked(boxing, 2) : boxingDay === 0 ? addUnchecked(boxing, 1) : boxing); }
}

function calculateEasterSunday(year: number): IsoDate {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  return iso(year, month, ((h + l - 7 * m + 114) % 31) + 1);
}

function nthWeekday(year: number, month: number, weekday: number, occurrence: number): IsoDate {
  const first = new Date(Date.UTC(year, month - 1, 1));
  return iso(year, month, 1 + ((weekday - first.getUTCDay() + 7) % 7) + (occurrence - 1) * 7);
}
function lastWeekday(year: number, month: number, weekday: number): IsoDate {
  const last = new Date(Date.UTC(year, month, 0));
  return iso(year, month, last.getUTCDate() - ((last.getUTCDay() - weekday + 7) % 7));
}
function lastSunday(year: number, month: number): IsoDate { return lastWeekday(year, month, 0); }
function iso(year: number, month: number, day: number): IsoDate { return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`; }
function addUnchecked(date: IsoDate, days: number): IsoDate { const value = utcDate(date); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); }
function utcDate(date: IsoDate): Date { return new Date(`${date}T00:00:00.000Z`); }
