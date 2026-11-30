// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { baseConfig } from '../helpers/content-fixture';
import type { CalendarConfig, Manifest } from '../../src/content/types';
import { clock } from '../../src/core/clock';
import { createProgressStore } from '../../src/core/storage';

vi.mock('../../src/content/loader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/content/loader')>()),
  loadManifest: vi.fn(),
}));

import { loadManifest } from '../../src/content/loader';
import { createApp, registerSurpriseHandlers, type AppController } from '../../src/ui/app';
import { createProgress } from '../../src/ui/progress';

const realNow = clock.now;
let config: CalendarConfig;
let apps: AppController[] = [];

const manifestOf = (...days: number[]): Manifest => ({
  calendarId: config.id,
  generatedAt: '2026-12-03T00:00:00Z',
  days: days.map((day) => ({ day, file: `days/day-${day}.json`, version: 'v1', title: `Título ${day}` })),
});

function mount(): AppController {
  const root = document.createElement('main');
  document.body.append(root);
  const app = createApp(root, { config, manifest: manifestOf(1), store: createProgressStore(config.id, null) });
  apps.push(app);
  return app;
}

function becomeVisible(): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
  config = baseConfig();
  clock.now = () => new Date();
  location.hash = '';
  vi.mocked(loadManifest).mockReset();
  vi.mocked(loadManifest).mockResolvedValue(manifestOf(1, 2));
});

afterEach(() => {
  for (const a of apps) a.destroy();
  apps = [];
  clock.now = realNow;
  document.body.innerHTML = '';
  registerSurpriseHandlers(null);
  vi.useRealTimers();
  delete (document as { visibilityState?: unknown }).visibilityState;
});

describe('manifiesto fresco', () => {
  it('al volver a ser visible vuelve a pedir el manifiesto (máximo una vez por minuto) y aparece el día nuevo', async () => {
    const app = mount();
    expect(app.getManifest().days).toHaveLength(1);

    vi.setSystemTime(new Date('2026-12-03T12:02:00Z'));
    becomeVisible();
    await vi.advanceTimersByTimeAsync(0);
    expect(loadManifest).toHaveBeenCalledTimes(1);
    expect(app.getManifest().days.map((d) => d.day)).toEqual([1, 2]);
    expect(document.querySelector('button.tile[data-day="2"]')!.classList.contains('tile--available')).toBe(true);

    vi.setSystemTime(new Date('2026-12-03T12:02:30Z'));
    becomeVisible();
    await vi.advanceTimersByTimeAsync(0);
    expect(loadManifest).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date('2026-12-03T12:03:10Z'));
    becomeVisible();
    await vi.advanceTimersByTimeAsync(0);
    expect(loadManifest).toHaveBeenCalledTimes(2);
  });

  it('un fallo es silencioso y conserva el manifiesto anterior', async () => {
    vi.mocked(loadManifest).mockRejectedValue(new Error('offline'));
    const app = mount();
    vi.setSystemTime(new Date('2026-12-03T12:05:00Z'));
    becomeVisible();
    await vi.advanceTimersByTimeAsync(0);
    expect(loadManifest).toHaveBeenCalledTimes(1);
    expect(app.getManifest().days.map((d) => d.day)).toEqual([1]);
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('tras un desbloqueo (medianoche con la página abierta) también se refresca', async () => {
    vi.setSystemTime(new Date('2026-12-04T05:59:00Z'));
    mount();
    await vi.advanceTimersByTimeAsync(61_000);
    expect(loadManifest).toHaveBeenCalledTimes(1);
  });
});

describe('manifiesto fresco: desbloqueo poco después de abrir', () => {
  it('un desbloqueo 10 s después de montar también refresca (el límite de 60 s no lo bloquea)', async () => {
    vi.setSystemTime(new Date('2026-12-04T05:59:50Z'));
    mount();
    await vi.advanceTimersByTimeAsync(11_000);
    expect(loadManifest).toHaveBeenCalledTimes(1);
  });
});

describe('progreso: rebote del corazón', () => {
  it('rebota al subir el número de descubiertas, no en la primera pintura', () => {
    const p = createProgress();
    p.update(3, 24);
    expect(p.el.classList.contains('progress--bump')).toBe(false);
    p.update(4, 24);
    expect(p.el.classList.contains('progress--bump')).toBe(true);
  });

  it('si hay un modal abierto espera a que se cierre', () => {
    const p = createProgress();
    p.update(3, 24);
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.append(dialog);
    p.update(4, 24);
    expect(p.el.classList.contains('progress--bump')).toBe(false);
    dialog.remove();
    p.update(4, 24);
    expect(p.el.classList.contains('progress--bump')).toBe(true);
  });
});
