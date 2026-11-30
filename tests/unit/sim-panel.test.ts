// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { baseConfig } from '../helpers/content-fixture';
import { clock } from '../../src/core/clock';
import { createProgressStore } from '../../src/core/storage';
import { unlockInstant } from '../../src/core/time';
import { mountSimPanel } from '../../src/dev/sim-panel';
import type { AppController } from '../../src/ui/app';

const realNow = clock.now;

afterEach(() => {
  clock.now = realNow;
  document.body.innerHTML = '';
  sessionStorage.clear();
  vi.useRealTimers();
});

describe('panel de simulación', () => {
  it('el campo de fecha interpreta los segundos cuando vienen', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T12:00:00Z'));
    const config = baseConfig();
    const app = { config, store: createProgressStore(config.id, null), refresh() {}, setPublishedFilter() {}, showCelebration() {} } as unknown as AppController;
    mountSimPanel(app);

    const input = document.querySelector<HTMLInputElement>('input[type="datetime-local"]')!;
    const apply = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Aplicar')!;
    input.value = '2026-12-01T00:00:30';
    apply.click();
    expect(clock.now().getTime()).toBe(unlockInstant(1, config).getTime() + 30_000);

    input.value = '2026-12-01T00:00';
    apply.click();
    expect(clock.now().getTime()).toBe(unlockInstant(1, config).getTime());
  });
});
