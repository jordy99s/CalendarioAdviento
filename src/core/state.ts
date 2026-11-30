import type { CalendarConfig } from '../content/types';
import { calendarDays, isUnlocked } from './time';

export type DayState = 'locked' | 'available' | 'opened' | 'pending';

export interface StateContext {
  now: Date;
  config: CalendarConfig;
  published: ReadonlySet<number>;
  opened: ReadonlySet<number>;
}

/** Strict order: locked > pending > opened > available. A tampered `opened` entry never unlocks a day. */
export function getDayState(day: number, ctx: StateContext): DayState {
  if (!isUnlocked(day, ctx.now, ctx.config)) return 'locked';
  if (!ctx.published.has(day)) return 'pending';
  if (ctx.opened.has(day)) return 'opened';
  return 'available';
}

/** Days that are unlocked, published and opened (garbage in `opened` is ignored). */
export function countDiscovered(ctx: StateContext): number {
  let n = 0;
  for (const day of calendarDays(ctx.config)) if (getDayState(day, ctx) === 'opened') n++;
  return n;
}

export function totalDays(config: CalendarConfig): number {
  return calendarDays(config).length;
}

export function orderedDays(config: CalendarConfig): number[] {
  return config.order === 'chronological' ? calendarDays(config) : [...config.order];
}
