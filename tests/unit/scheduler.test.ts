// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { baseConfig } from '../helpers/content-fixture';
import { startScheduler } from '../../src/core/scheduler';

// Medianoche de Managua del 3 de diciembre = 06:00Z.
const config = baseConfig();

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('startScheduler', () => {
  it('llama a onTick cada segundo y a onUnlock una sola vez al cruzar la medianoche', () => {
    vi.setSystemTime(new Date('2026-12-03T05:59:58Z'));
    const onTick = vi.fn();
    const onUnlock = vi.fn();
    const stop = startScheduler({ now: () => new Date(), config, onTick, onUnlock });

    vi.advanceTimersByTime(3000);

    expect(onUnlock).toHaveBeenCalledTimes(1);
    expect(onTick.mock.calls.length).toBeGreaterThanOrEqual(3);
    const unlockAt = (onUnlock.mock.calls[0]![0] as Date).getTime();
    expect(unlockAt).toBeGreaterThanOrEqual(new Date('2026-12-03T06:00:00Z').getTime());
    stop();
  });

  it('alinea los tics al inicio de cada segundo', () => {
    vi.setSystemTime(new Date('2026-12-03T05:59:58.400Z'));
    const stamps: number[] = [];
    const stop = startScheduler({
      now: () => new Date(),
      config,
      onTick: (n) => stamps.push(n.getTime() % 1000),
      onUnlock: () => {},
    });
    vi.advanceTimersByTime(3000);
    expect(stamps.length).toBeGreaterThanOrEqual(3);
    expect(stamps.every((ms) => ms === 0)).toBe(true);
    stop();
  });

  it('tras un salto de reloj de 2 días sin tics, visibilitychange dispara onUnlock', () => {
    vi.setSystemTime(new Date('2026-12-03T10:00:00Z'));
    const onUnlock = vi.fn();
    const onTick = vi.fn();
    const stop = startScheduler({ now: () => new Date(), config, onTick, onUnlock });

    vi.setSystemTime(new Date('2026-12-05T10:00:00Z')); // el teléfono durmió: ningún tic corrió
    expect(onUnlock).not.toHaveBeenCalled();
    document.dispatchEvent(new Event('visibilitychange'));

    expect(onUnlock).toHaveBeenCalledTimes(1);
    expect(onTick).toHaveBeenCalled();
    stop();
  });

  it('también reacciona a focus y pageshow', () => {
    vi.setSystemTime(new Date('2026-12-03T10:00:00Z'));
    const onUnlock = vi.fn();
    const stop = startScheduler({ now: () => new Date(), config, onTick: () => {}, onUnlock });

    vi.setSystemTime(new Date('2026-12-04T10:00:00Z'));
    window.dispatchEvent(new Event('focus'));
    expect(onUnlock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date('2026-12-05T10:00:00Z'));
    window.dispatchEvent(new Event('pageshow'));
    expect(onUnlock).toHaveBeenCalledTimes(2);
    stop();
  });

  it('la función de parada cancela temporizadores y escuchas', () => {
    vi.setSystemTime(new Date('2026-12-03T05:59:58Z'));
    const onTick = vi.fn();
    const onUnlock = vi.fn();
    const stop = startScheduler({ now: () => new Date(), config, onTick, onUnlock });
    stop();
    vi.advanceTimersByTime(5000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(onTick).not.toHaveBeenCalled();
    expect(onUnlock).not.toHaveBeenCalled();
  });
});
