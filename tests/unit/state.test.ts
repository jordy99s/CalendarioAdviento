import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CalendarConfig } from '../../src/content/types';
import { clock } from '../../src/core/clock';
import { countDiscovered, getDayState, orderedDays, totalDays, type StateContext } from '../../src/core/state';

const base = JSON.parse(readFileSync('tests/fixtures/content/calendar.json', 'utf8')) as CalendarConfig;
const cfg = (over: Partial<CalendarConfig> = {}): CalendarConfig => ({ ...base, ...over });
const ctx = (now: string, published: number[], opened: number[], config = cfg()): StateContext => ({
  now: new Date(now),
  config,
  published: new Set(published),
  opened: new Set(opened),
});

function suite() {
  describe('getDayState', () => {
    const c = ctx('2026-12-03T12:00:00Z', [1, 2, 4], [1, 10]);
    it('opened / available / pending / locked', () => {
      expect(getDayState(1, c)).toBe('opened');
      expect(getDayState(2, c)).toBe('available');
      expect(getDayState(3, c)).toBe('pending');
      expect(getDayState(4, c)).toBe('locked');
    });
    it('a tampered future day in opened stays locked', () => {
      expect(getDayState(10, c)).toBe('locked');
    });
    it('locked wins even when published and opened', () => {
      expect(getDayState(10, ctx('2026-12-03T12:00:00Z', [10], [10]))).toBe('locked');
    });
    it('unlocked but unpublished is pending even if in opened', () => {
      expect(getDayState(3, ctx('2026-12-03T12:00:00Z', [], [3]))).toBe('pending');
    });
  });

  describe('countDiscovered', () => {
    it('counts only unlocked + published + opened', () => {
      expect(countDiscovered(ctx('2026-12-03T12:00:00Z', [1, 2, 4], [1, 10]))).toBe(1);
      expect(countDiscovered(ctx('2026-12-03T12:00:00Z', [1, 2, 4], [1, 2, 4, 3, 99, -1]))).toBe(2);
    });
    it('ignores garbage entries', () => {
      expect(countDiscovered(ctx('2026-12-24T12:00:00Z', [1], [1, 1.5, 0, 26, 500]))).toBe(1);
    });
  });

  describe('totalDays / orderedDays', () => {
    it('totalDays', () => {
      expect(totalDays(cfg())).toBe(24);
      expect(totalDays(cfg({ enableDay25: true }))).toBe(25);
    });
    it('chronological', () => {
      expect(orderedDays(cfg())).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    });
    it('custom order is respected', () => {
      const order = [3, 1, 2, ...Array.from({ length: 21 }, (_, i) => i + 4)];
      expect(orderedDays(cfg({ order }))).toEqual(order);
    });
  });
}

describe('state (default device TZ)', suite);

describe('state (device TZ = Asia/Tokyo)', () => {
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

describe('clock', () => {
  it('now() returns a Date and can be replaced', () => {
    expect(clock.now()).toBeInstanceOf(Date);
    const orig = clock.now;
    clock.now = () => new Date('2026-12-01T00:00:00Z');
    expect(clock.now().toISOString()).toBe('2026-12-01T00:00:00.000Z');
    clock.now = orig;
  });
});
