import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CalendarConfig } from '../../src/content/types';
import {
  calendarDays,
  calendarPhase,
  formatLongDate,
  getZonedParts,
  isUnlocked,
  lastDay,
  nextUnlockInstant,
  splitDuration,
  unlockInstant,
  zonedDateTimeToInstant,
} from '../../src/core/time';

const base = JSON.parse(readFileSync('tests/fixtures/content/calendar.json', 'utf8')) as CalendarConfig;
const cfg = (over: Partial<CalendarConfig> = {}): CalendarConfig => ({ ...base, ...over });
const d = (iso: string) => new Date(iso);

function suite() {
  describe('getZonedParts', () => {
    it('reads wall-clock parts in the given zone', () => {
      expect(getZonedParts(d('2026-12-01T06:00:00Z'), 'America/Managua')).toEqual({
        year: 2026, month: 12, day: 1, hour: 0, minute: 0, second: 0,
      });
      expect(getZonedParts(d('2026-12-01T05:59:59Z'), 'America/Managua')).toEqual({
        year: 2026, month: 11, day: 30, hour: 23, minute: 59, second: 59,
      });
    });
    it('never returns hour 24 at midnight', () => {
      expect(getZonedParts(d('2026-12-01T00:00:00Z'), 'UTC').hour).toBe(0);
    });
  });

  describe('zonedDateTimeToInstant', () => {
    it('converts Managua midnight to 06:00Z', () => {
      expect(zonedDateTimeToInstant(2026, 12, 1, 0, 0, 'America/Managua').toISOString()).toBe('2026-12-01T06:00:00.000Z');
    });
    it('handles zones with DST (Madrid winter +1, summer +2)', () => {
      expect(zonedDateTimeToInstant(2026, 12, 1, 0, 0, 'Europe/Madrid').toISOString()).toBe('2026-11-30T23:00:00.000Z');
      expect(zonedDateTimeToInstant(2026, 7, 1, 0, 0, 'Europe/Madrid').toISOString()).toBe('2026-06-30T22:00:00.000Z');
    });
    it('is correct right after a DST change', () => {
      // US spring forward 2026-03-08: 12:00 New York is UTC-4 (16:00Z)
      expect(zonedDateTimeToInstant(2026, 3, 8, 12, 0, 'America/New_York').toISOString()).toBe('2026-03-08T16:00:00.000Z');
    });
  });

  describe('calendar range', () => {
    it('lastDay and calendarDays', () => {
      expect(lastDay(cfg())).toBe(24);
      expect(lastDay(cfg({ enableDay25: true }))).toBe(25);
      expect(calendarDays(cfg())).toHaveLength(24);
      expect(calendarDays(cfg())[0]).toBe(1);
      expect(calendarDays(cfg())[23]).toBe(24);
      expect(calendarDays(cfg({ enableDay25: true }))).toHaveLength(25);
    });
  });

  describe('unlockInstant / isUnlocked', () => {
    it('unlocks at 00:00 Managua', () => {
      expect(unlockInstant(1, cfg()).toISOString()).toBe('2026-12-01T06:00:00.000Z');
      expect(unlockInstant(24, cfg()).toISOString()).toBe('2026-12-24T06:00:00.000Z');
    });
    it('isUnlocked boundary is exact to the millisecond', () => {
      expect(isUnlocked(1, d('2026-12-01T05:59:59.999Z'), cfg())).toBe(false);
      expect(isUnlocked(1, d('2026-12-01T06:00:00.000Z'), cfg())).toBe(true);
    });
    it('respects unlockTime', () => {
      expect(unlockInstant(1, cfg({ unlockTime: '07:30' })).toISOString()).toBe('2026-12-01T13:30:00.000Z');
    });
    it('respects another timezone', () => {
      expect(unlockInstant(1, cfg({ timezone: 'Europe/Madrid' })).toISOString()).toBe('2026-11-30T23:00:00.000Z');
    });
  });

  describe('calendarPhase', () => {
    it('before / active / after', () => {
      expect(calendarPhase(d('2026-11-30T16:00:00Z'), cfg())).toBe('before');
      expect(calendarPhase(d('2026-12-10T12:00:00Z'), cfg())).toBe('active');
      expect(calendarPhase(d('2026-12-25T05:59:00Z'), cfg())).toBe('active');
      expect(calendarPhase(d('2026-12-25T06:00:00Z'), cfg())).toBe('after');
    });
    it('enableDay25 extends the active window', () => {
      expect(calendarPhase(d('2026-12-25T06:00:00Z'), cfg({ enableDay25: true }))).toBe('active');
      expect(calendarPhase(d('2026-12-26T06:00:00Z'), cfg({ enableDay25: true }))).toBe('after');
    });
  });

  describe('nextUnlockInstant', () => {
    it('returns the next future unlock', () => {
      expect(nextUnlockInstant(d('2026-12-03T10:00:00Z'), cfg())?.toISOString()).toBe('2026-12-04T06:00:00.000Z');
      expect(nextUnlockInstant(d('2026-11-20T00:00:00Z'), cfg())?.toISOString()).toBe('2026-12-01T06:00:00.000Z');
    });
    it('returns null after the last unlock', () => {
      expect(nextUnlockInstant(d('2026-12-24T07:00:00Z'), cfg())).toBeNull();
    });
  });

  describe('splitDuration', () => {
    it('splits ms into d/h/m/s', () => {
      expect(splitDuration(90061000)).toEqual({ days: 1, hours: 1, minutes: 1, seconds: 1 });
      expect(splitDuration(999)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
    });
    it('negative values collapse to zero', () => {
      expect(splitDuration(-5000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
    });
  });

  describe('formatLongDate', () => {
    it('formats in es-NI in the configured zone', () => {
      // 2026-12-01T12:00Z is Tuesday 1 Dec in Managua
      expect(formatLongDate(d('2026-12-01T12:00:00Z'), cfg())).toBe('martes, 1 de diciembre');
    });
    it('uses the configured zone, not UTC', () => {
      // 03:00Z on Dec 2 is still Dec 1 (21:00) in Managua
      expect(formatLongDate(d('2026-12-02T03:00:00Z'), cfg())).toBe('martes, 1 de diciembre');
    });
  });
}

describe('time (default device TZ)', suite);

describe('time (device TZ = Asia/Tokyo)', () => {
  let prev: string | undefined;
  beforeAll(() => {
    prev = process.env.TZ;
    process.env.TZ = 'Asia/Tokyo';
  });
  afterAll(() => {
    if (prev === undefined) delete process.env.TZ;
    else process.env.TZ = prev;
  });
  suite();
});
