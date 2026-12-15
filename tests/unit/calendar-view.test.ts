// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { baseConfig } from '../helpers/content-fixture';
import type { CalendarConfig, Manifest, ManifestEntry } from '../../src/content/types';
import { clock } from '../../src/core/clock';
import { createProgressStore, type ProgressStore } from '../../src/core/storage';
import { createApp, registerSurpriseHandlers, type AppController } from '../../src/ui/app';
import { parseRoute } from '../../src/ui/router';
import { nudge, tileVariant } from '../../src/ui/tile';
import { ui } from '../../src/ui/strings';

const realNow = clock.now;
let config: CalendarConfig;
let apps: AppController[] = [];

function entry(day: number, over: Partial<ManifestEntry> = {}): ManifestEntry {
  return {
    day,
    file: `days/day-${String(day).padStart(2, '0')}.json`,
    version: 'v1',
    title: `Título secreto ${day}`,
    ...over,
  };
}

function manifestOf(...days: number[]): Manifest {
  return { calendarId: config.id, generatedAt: '2026-12-03T00:00:00Z', days: days.map((d) => entry(d)) };
}

function mount(opts: { manifest?: Manifest; store?: ProgressStore } = {}): { root: HTMLElement; app: AppController } {
  const root = document.createElement('main');
  root.id = 'app';
  document.body.append(root);
  const store = opts.store ?? createProgressStore(config.id, null);
  const app = createApp(root, { config, manifest: opts.manifest ?? manifestOf(1, 2, 4), store });
  apps.push(app);
  return { root, app };
}

const tile = (root: HTMLElement, day: number): HTMLButtonElement =>
  root.querySelector<HTMLButtonElement>(`button.tile[data-day="${day}"]`)!;

beforeEach(() => {
  config = baseConfig();
  clock.now = () => new Date('2026-12-03T12:00:00Z');
  location.hash = '';
});

afterEach(() => {
  for (const a of apps) a.destroy();
  apps = [];
  clock.now = realNow;
  document.body.innerHTML = '';
  document.body.className = '';
  document.documentElement.className = '';
  registerSurpriseHandlers(null);
  vi.useRealTimers();
});

describe('calendario: casillas y estados', () => {
  function persistentStoreWithDay1Opened(): ProgressStore {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    } as unknown as Storage;
    const store = createProgressStore(config.id, storage);
    store.markOpened(1, new Date('2026-12-01T15:00:00Z'));
    return store;
  }

  it('renderiza 24 casillas con los cuatro estados según el reloj', () => {
    const { root } = mount({ store: persistentStoreWithDay1Opened() });
    expect(root.querySelectorAll('button.tile')).toHaveLength(24);

    expect(tile(root, 1).classList.contains('tile--opened')).toBe(true);
    expect(tile(root, 2).classList.contains('tile--available')).toBe(true);
    expect(tile(root, 3).classList.contains('tile--pending')).toBe(true);
    expect(tile(root, 4).classList.contains('tile--locked')).toBe(true);
    expect(tile(root, 24).classList.contains('tile--final')).toBe(true);
    expect(tile(root, 24).classList.contains('tile--locked')).toBe(true);
  });

  it('la casilla abierta muestra el título del manifiesto; la bloqueada jamás contiene el del día 4', () => {
    const { root } = mount({ store: persistentStoreWithDay1Opened() });
    expect(tile(root, 1).textContent).toContain('Título secreto 1');
    expect(tile(root, 4).textContent).not.toContain('Título secreto 4');
    expect(tile(root, 4).innerHTML).not.toContain('Título secreto 4');
    expect(root.innerHTML).not.toContain('Título secreto 4');
    // tampoco se filtra en los atributos accesibles
    expect(tile(root, 4).getAttribute('aria-label')).not.toContain('Título secreto');
    // el disponible tampoco enseña título antes de abrirse
    expect(tile(root, 2).textContent).not.toContain('Título secreto 2');
  });

  it('aria-label de cada estado', () => {
    const { root } = mount({ store: persistentStoreWithDay1Opened() });
    expect(tile(root, 1).getAttribute('aria-label')).toBe('Día 1, abierto: Título secreto 1');
    expect(tile(root, 2).getAttribute('aria-label')).toBe('Día 2, disponible: ábreme');
    expect(tile(root, 3).getAttribute('aria-label')).toBe('Día 3, preparándose');
    // 12:00Z del 3 → el día 4 se abre a las 06:00Z del 4: faltan 18 h
    expect(tile(root, 4).getAttribute('aria-label')).toBe('Día 4, bloqueado: se abre en 18 horas');
    // y el día 5 en 1 día y 18 h
    expect(tile(root, 5).getAttribute('aria-label')).toBe('Día 5, bloqueado: se abre en 1 día');
  });

  it('un día abierto en LocalStorage pero aún futuro sigue bloqueado y no suma progreso', () => {
    const store = persistentStoreWithDay1Opened();
    store.markOpened(20, new Date('2026-12-01T15:00:00Z')); // manipulado
    const { root } = mount({ store });
    expect(tile(root, 20).classList.contains('tile--locked')).toBe(true);
    expect(root.querySelector('.progress__text')!.textContent).toBe('Has descubierto 1 de nuestras 24 sorpresas');
  });

  it('indicador de progreso accesible', () => {
    const { root } = mount({ store: persistentStoreWithDay1Opened() });
    expect(root.querySelector('.progress__text')!.textContent).toBe('Has descubierto 1 de nuestras 24 sorpresas');
    const bar = root.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('24');
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
  });

  it('cabecera: título, subtítulo, fecha larga y mensaje secundario', () => {
    const { root } = mount();
    expect(root.querySelector('h1')!.textContent).toBe(config.title);
    expect(root.textContent).toContain(config.subtitle);
    expect(root.querySelector('.calendar__date')!.textContent).toMatch(/jueves,? 3 de diciembre/i);
    expect(config.messages.secondary).toContain(root.querySelector('.calendar__note')!.textContent);
  });

  it('contador: "Próxima sorpresa en HH:MM:SS" con aria-live="off"', () => {
    const { root } = mount();
    const line = root.querySelector('.countdown__line')!;
    expect(line.textContent).toBe('Próxima sorpresa en 18:00:00');
    expect(line.getAttribute('aria-live')).toBe('off');
  });
});

describe('calendario: interacción', () => {
  it('casilla bloqueada: nudge y toast con mensaje y tiempo restante', () => {
    const { root } = mount();
    tile(root, 4).click();
    expect(tile(root, 4).classList.contains('tile--nudge')).toBe(true);
    const toast = document.querySelector('[role="status"] .toast')!;
    expect(config.messages.locked.some((m) => toast.textContent!.includes(m))).toBe(true);
    expect(toast.textContent).toContain('Se abre en 18 h');
  });

  it('casilla pendiente: toast con el mensaje completo y no abre nada', () => {
    const openDay = vi.fn();
    registerSurpriseHandlers({ openDay, showCelebration: vi.fn() });
    const { root } = mount();
    tile(root, 3).click();
    expect(document.querySelector('[role="status"] .toast')!.textContent).toContain(config.messages.pending[0]);
    expect(openDay).not.toHaveBeenCalled();
  });

  it('casilla disponible y abierta delegan en el gancho de la Tarea 9 con el disparador', () => {
    const openDay = vi.fn();
    registerSurpriseHandlers({ openDay, showCelebration: vi.fn() });
    const { root, app } = mount();
    tile(root, 2).click();
    expect(openDay).toHaveBeenCalledWith(2, app, tile(root, 2));
  });

  it('sin gancho registrado, openDay muestra un toast', () => {
    const { root } = mount();
    tile(root, 2).click();
    expect(document.querySelector('[role="status"] .toast')).not.toBeNull();
  });

  it('refresh() reutiliza el mismo botón (el foco y el disparador siguen vivos) y cambia su estado', () => {
    const store = createProgressStore(config.id, null);
    const { root, app } = mount({ store });
    const btn = tile(root, 2);
    expect(btn.classList.contains('tile--available')).toBe(true);
    store.markOpened(2, new Date('2026-12-03T12:00:00Z'));
    app.refresh();
    expect(tile(root, 2)).toBe(btn);
    expect(btn.classList.contains('tile--opened')).toBe(true);
    expect(btn.textContent).toContain('Título secreto 2');
  });

  it('cuando el reloj cruza la medianoche, la casilla pasa de bloqueada a disponible y se anuncia', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T05:59:58Z'));
    clock.now = () => new Date();
    const { root } = mount();
    expect(tile(root, 4).classList.contains('tile--locked')).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(tile(root, 4).classList.contains('tile--available')).toBe(true);
    expect(document.querySelector('[role="status"]')!.textContent).toContain(ui.newSurprise);
  });

  it('setPublishedFilter oculta días publicados (simulador)', () => {
    const { root, app } = mount();
    expect(tile(root, 2).classList.contains('tile--available')).toBe(true);
    app.setPublishedFilter((d) => d !== 2);
    expect(tile(root, 2).classList.contains('tile--pending')).toBe(true);
    app.setPublishedFilter(null);
    expect(tile(root, 2).classList.contains('tile--available')).toBe(true);
  });
});

describe('aviso de almacenamiento y navegación', () => {
  it('con un store no persistente aparece ui.storageWarning y se puede descartar', () => {
    const { root } = mount();
    expect(root.textContent).toContain(ui.storageWarning);
    root.querySelector<HTMLButtonElement>('.notice button')!.click();
    expect(root.textContent).not.toContain(ui.storageWarning);
    // el descarte vive en memoria: otro refresh no lo vuelve a mostrar
    apps[0]!.refresh();
    expect(root.textContent).not.toContain(ui.storageWarning);
  });

  it('con almacenamiento persistente no hay aviso', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    } as unknown as Storage;
    const { root } = mount({ store: createProgressStore(config.id, storage) });
    expect(root.textContent).not.toContain(ui.storageWarning);
  });

  it('navigate cambia entre bienvenida, calendario y álbum', () => {
    const { root, app } = mount();
    expect(root.querySelector('.calendar')).not.toBeNull();
    app.navigate('welcome');
    expect(root.querySelector('.welcome')).not.toBeNull();
    expect(root.querySelector('.calendar')).toBeNull();
    app.navigate('album');
    expect(root.querySelector('.album-placeholder')).not.toBeNull();
    app.navigate('calendar');
    expect(root.querySelector('.calendar')).not.toBeNull();
  });

  it('el botón de la bienvenida marca la introducción como vista y vuelve al calendario', () => {
    const store = createProgressStore(config.id, null);
    const { root, app } = mount({ store });
    app.navigate('welcome');
    expect(store.get().introSeen).toBe(false);
    root.querySelector<HTMLButtonElement>('.welcome .btn')!.click();
    expect(store.get().introSeen).toBe(true);
    expect(root.querySelector('.calendar')).not.toBeNull();
  });

  it('el botón de música no existe si music.src es null', () => {
    const { root } = mount();
    expect(root.querySelector('[data-action="music"]')).toBeNull();
    expect(root.querySelector('[data-action="effects"]')).not.toBeNull();
    expect(root.querySelector('[data-action="intro"]')).not.toBeNull();
  });

  it('el botón de efectos guarda la preferencia y actualiza data-effects', () => {
    const store = createProgressStore(config.id, null);
    const { root } = mount({ store });
    root.querySelector<HTMLButtonElement>('[data-action="effects"]')!.click();
    expect(store.get().prefs.effects).toBe(false);
    expect(document.documentElement.dataset.effects).toBe('off');
    root.querySelector<HTMLButtonElement>('[data-action="effects"]')!.click();
    expect(store.get().prefs.effects).toBe(true);
    expect(document.documentElement.dataset.effects).toBe('on');
  });
});

describe('nudge', () => {
  it('quita la clase por tiempo aunque animationend nunca llegue (movimiento reducido)', () => {
    vi.useFakeTimers();
    try {
      const el = document.createElement('button');
      nudge(el);
      expect(el.classList.contains('tile--nudge')).toBe(true);
      vi.advanceTimersByTime(499);
      expect(el.classList.contains('tile--nudge')).toBe(true);
      vi.advanceTimersByTime(2);
      expect(el.classList.contains('tile--nudge')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('quita la clase con animationend y un segundo nudge reinicia la guarda', () => {
    vi.useFakeTimers();
    try {
      const el = document.createElement('button');
      nudge(el);
      vi.advanceTimersByTime(300);
      nudge(el);
      vi.advanceTimersByTime(300); // el primer temporizador ya habría vencido
      expect(el.classList.contains('tile--nudge')).toBe(true);
      el.dispatchEvent(new Event('animationend'));
      expect(el.classList.contains('tile--nudge')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('router y variantes', () => {
  it('parseRoute', () => {
    expect(parseRoute('#/album')).toBe('album');
    expect(parseRoute('#/bienvenida')).toBe('welcome');
    expect(parseRoute('#/')).toBe('calendar');
    expect(parseRoute('')).toBe('calendar');
    expect(parseRoute('#/loquesea')).toBe('calendar');
  });

  it('tileVariant: la última casilla es "final"; el resto rota gift/envelope/window/tag', () => {
    expect(tileVariant(1, config)).toBe('gift');
    expect(tileVariant(2, config)).toBe('envelope');
    expect(tileVariant(3, config)).toBe('window');
    expect(tileVariant(4, config)).toBe('tag');
    expect(tileVariant(5, config)).toBe('gift');
    expect(tileVariant(24, config)).toBe('final');
    expect(tileVariant(23, config)).toBe('window');
    config.enableDay25 = true;
    expect(tileVariant(24, config)).toBe('tag');
    expect(tileVariant(25, config)).toBe('final');
  });

  it('tileVariant: el día de su cumpleaños es "birthday" (nunca le quita su caja a la final)', () => {
    config.birthdayDay = 21;
    expect(tileVariant(21, config)).toBe('birthday');
    expect(tileVariant(20, config)).toBe('tag');
    config.birthdayDay = 24;
    expect(tileVariant(24, config)).toBe('final');
  });
});

describe('casilla de cumpleaños', () => {
  it('disponible: diseño propio, su mensaje y la celda que ocupa dos filas', () => {
    config.birthdayDay = 3; // el reloj de las pruebas está en el 3 de diciembre
    const { root } = mount({ manifest: manifestOf(1, 2, 3) });
    const t = tile(root, 3);
    expect(t.classList.contains('tile--birthday')).toBe(true);
    expect(t.classList.contains('tile--available')).toBe(true);
    expect(t.querySelector('.tile__label')!.textContent).toBe(ui.birthdayAvailable);
    expect(t.querySelector('.art--cake svg')).not.toBeNull();
    expect(t.querySelector('.art--sub')!.textContent).toBe(ui.birthdaySub);
    expect(t.getAttribute('aria-label')).toBe(ui.tileAvailable(3));
    expect(t.closest('li')!.classList.contains('grid__cell--birthday')).toBe(true);
    expect(tile(root, 2).closest('li')!.classList.contains('grid__cell--birthday')).toBe(false);
  });

  it('bloqueada: mismo diseño con candado y sin su título', () => {
    config.birthdayDay = 21;
    const { root } = mount();
    const t = tile(root, 21);
    expect(t.classList.contains('tile--birthday')).toBe(true);
    expect(t.classList.contains('tile--locked')).toBe(true);
    expect(t.querySelector('.tile__lock')).not.toBeNull();
    expect(t.textContent).not.toContain('Título secreto');
  });
});
