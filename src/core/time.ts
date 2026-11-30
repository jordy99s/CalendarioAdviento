import type { CalendarConfig } from '../content/types';

/*
 * Device-timezone independent: only Intl with an explicit `timeZone` and UTC
 * getters / Date.UTC are used. Local-time Date getters (getHours, getDate,
 * getTimezoneOffset, ...) are intentionally never called.
 */

export interface ZonedParts { year: number; month: number; day: number; hour: number; minute: number; second: number }

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const formatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

export function getZonedParts(instant: Date, timeZone: string): ZonedParts {
  const out: Record<string, number> = {};
  const n = (k: string): number => out[k] ?? 0;
  for (const p of partsFormatter(timeZone).formatToParts(instant)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return {
    year: n('year'),
    month: n('month'),
    day: n('day'),
    hour: n('hour') % 24, // defensive: some engines report midnight as 24
    minute: n('minute'),
    second: n('second'),
  };
}

function asUTC(p: ZonedParts): number {
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

/** Instant at which the wall clock in `timeZone` reads the given date/time. */
export function zonedDateTimeToInstant(
  year: number, month: number, day: number, hour: number, minute: number, timeZone: string,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let t = guess - (asUTC(getZonedParts(new Date(guess), timeZone)) - guess);
  // second pass covers a DST change between `guess` and `t`
  t = guess - (asUTC(getZonedParts(new Date(t), timeZone)) - t);
  return new Date(t);
}

export function lastDay(config: CalendarConfig): number {
  return config.enableDay25 ? 25 : config.endDay;
}

export function calendarDays(config: CalendarConfig): number[] {
  const out: number[] = [];
  for (let d = config.startDay; d <= lastDay(config); d++) out.push(d);
  return out;
}

export function unlockInstant(day: number, config: CalendarConfig): Date {
  const [h = 0, m = 0] = config.unlockTime.split(':').map(Number);
  return zonedDateTimeToInstant(config.year, config.month, day, h, m, config.timezone);
}

export function isUnlocked(day: number, now: Date, config: CalendarConfig): boolean {
  return now.getTime() >= unlockInstant(day, config).getTime();
}

export function calendarPhase(now: Date, config: CalendarConfig): 'before' | 'active' | 'after' {
  const t = now.getTime();
  if (t < unlockInstant(config.startDay, config).getTime()) return 'before';
  if (t >= unlockInstant(lastDay(config), config).getTime() + DAY_MS) return 'after';
  return 'active';
}

export function nextUnlockInstant(now: Date, config: CalendarConfig): Date | null {
  for (const day of calendarDays(config)) {
    const u = unlockInstant(day, config);
    if (u.getTime() > now.getTime()) return u;
  }
  return null;
}

export function splitDuration(ms: number): { days: number; hours: number; minutes: number; seconds: number } {
  const total = ms > 0 ? Math.floor(ms / 1000) : 0;
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

export function formatLongDate(now: Date, config: CalendarConfig): string {
  return new Intl.DateTimeFormat('es-NI', {
    timeZone: config.timezone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now);
}
