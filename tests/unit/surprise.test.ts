// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { baseConfig, makeDay } from '../helpers/content-fixture';
import type { CalendarConfig, DayContent, Manifest } from '../../src/content/types';
import { clock } from '../../src/core/clock';
import { createProgressStore, type ProgressStore } from '../../src/core/storage';

vi.mock('../../src/content/loader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/content/loader')>()),
  loadDay: vi.fn(),
  loadManifest: vi.fn(),
}));
vi.mock('../../src/ui/celebration', () => ({ showCelebration: vi.fn(async () => {}) }));
vi.mock('../../src/ui/effects', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/ui/effects')>()),
  burstParticles: vi.fn(async () => {}),
  confettiRain: vi.fn(() => () => {}),
}));

import { loadDay } from '../../src/content/loader';
import { createApp, registerSurpriseHandlers, type AppController } from '../../src/ui/app';
import { renderAlbum } from '../../src/ui/album';
import { showCelebration } from '../../src/ui/celebration';
import { burstParticles, confettiRain } from '../../src/ui/effects';
import { openModal } from '../../src/ui/modal';
import { createMusicController } from '../../src/ui/music';
import { openingDuration, playOpeningSequence } from '../../src/ui/opening';
import { createSurpriseHandlers } from '../../src/ui/surprise-flow';
import { renderSurprise } from '../../src/ui/surprise-view';
import { ui } from '../../src/ui/strings';

const realNow = clock.now;
let config: CalendarConfig;
let apps: AppController[] = [];
const animateCalls: Array<{ duration: number; delay: number }> = [];

function manifestOf(...days: number[]): Manifest {
  return {
    calendarId: config.id,
    generatedAt: '2026-12-03T00:00:00Z',
    days: days.map((day) => ({
      day,
      file: `days/day-${String(day).padStart(2, '0')}.json`,
      version: 'v1',
      title: `Título ${day}`,
      cover: 'media/portada.jpg',
    })),
  };
}

function mount(opts: { days?: number[]; store?: ProgressStore } = {}): { root: HTMLElement; app: AppController; store: ProgressStore } {
  const root = document.createElement('main');
  root.id = 'app';
  document.body.append(root);
  const store = opts.store ?? createProgressStore(config.id, null);
  const app = createApp(root, { config, manifest: manifestOf(...(opts.days ?? [1, 2, 4])), store });
  apps.push(app);
  return { root, app, store };
}

const tile = (root: HTMLElement, day: number): HTMLButtonElement =>
  root.querySelector<HTMLButtonElement>(`button.tile[data-day="${day}"]`)!;
const modalEl = (): HTMLDialogElement | null => document.querySelector<HTMLDialogElement>('dialog.modal');

beforeEach(() => {
  config = baseConfig();
  clock.now = () => new Date('2026-12-03T12:00:00Z');
  location.hash = '';
  animateCalls.length = 0;

  // jsdom no trae <dialog> modal ni Web Animations.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  Element.prototype.animate = function animate(_frames: unknown, options?: number | KeyframeAnimationOptions) {
    const o = typeof options === 'number' ? { duration: options } : (options ?? {});
    animateCalls.push({ duration: Number(o.duration ?? 0), delay: Number(o.delay ?? 0) });
    return { finished: Promise.resolve(), cancel() {}, finish() {} } as unknown as Animation;
  };

  vi.mocked(loadDay).mockReset();
  vi.mocked(loadDay).mockImplementation(async (entry) => makeDay(entry.day, { title: `Título ${entry.day}`, blocks: [{ type: 'text', content: `Contenido del día ${entry.day}` }] }));
  vi.mocked(showCelebration).mockClear();
  vi.mocked(burstParticles).mockClear();
  vi.mocked(confettiRain).mockClear();
  registerSurpriseHandlers(createSurpriseHandlers());
});

afterEach(() => {
  for (const a of apps) a.destroy();
  apps = [];
  clock.now = realNow;
  document.body.innerHTML = '';
  document.body.className = '';
  document.documentElement.className = '';
  delete document.documentElement.dataset.effects;
  registerSurpriseHandlers(null);
  vi.useRealTimers();
});

describe('abrir una sorpresa', () => {
  it('un día disponible muestra el contenido, se marca como abierto y la casilla pasa a tile--opened', async () => {
    const { root, store } = mount();
    expect(tile(root, 2).classList.contains('tile--available')).toBe(true);
    tile(root, 2).click();
    expect(modalEl()).not.toBeNull();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain('Contenido del día 2'));
    expect(store.openedDays().has(2)).toBe(true);
    expect(tile(root, 2).classList.contains('tile--opened')).toBe(true);
    expect(loadDay).toHaveBeenCalledTimes(1);
  });

  it('no se marca como abierto antes de que el contenido se haya cargado', async () => {
    let release!: (d: DayContent) => void;
    vi.mocked(loadDay).mockImplementation(() => new Promise<DayContent>((r) => (release = r)));
    const { root, store } = mount();
    tile(root, 2).click();
    await Promise.resolve();
    await Promise.resolve();
    expect(store.openedDays().has(2)).toBe(false);
    release(makeDay(2));
    await vi.waitFor(() => expect(store.openedDays().has(2)).toBe(true));
  });

  it('un día bloqueado no llama a loadDay ni a markOpened (ni desde la consola)', () => {
    const { root, app, store } = mount();
    const spy = vi.spyOn(store, 'markOpened');
    tile(root, 24).click();
    app.openDay(24);
    app.openDay(5);
    expect(loadDay).not.toHaveBeenCalled();
    expect(spy).not.toHaveBeenCalled();
    expect(modalEl()).toBeNull();
    expect(document.querySelector('.toast')).not.toBeNull();
  });

  it('R10: AppController.openDay vuelve a comprobar el estado y no llama al gancho si el día está bloqueado o pendiente', () => {
    const openDay = vi.fn();
    registerSurpriseHandlers({ openDay, showCelebration: vi.fn() });
    const { app } = mount();
    app.openDay(4); // bloqueado (publicado pero aún futuro)
    app.openDay(3); // pendiente (desbloqueado y sin publicar)
    expect(openDay).not.toHaveBeenCalled();
    app.openDay(2);
    expect(openDay).toHaveBeenCalledTimes(1);
  });

  it('si loadDay falla: texto de error, botón Reintentar y NO se marca como abierto; reintentar funciona', async () => {
    vi.mocked(loadDay).mockRejectedValueOnce(new Error('404'));
    const { root, store } = mount();
    tile(root, 2).click();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain(ui.loadError));
    const retry = [...modalEl()!.querySelectorAll('button')].find((b) => b.textContent === ui.retry);
    expect(retry).toBeDefined();
    expect(store.openedDays().has(2)).toBe(false);
    expect(tile(root, 2).classList.contains('tile--available')).toBe(true);

    retry!.click();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain('Contenido del día 2'));
    expect(store.openedDays().has(2)).toBe(true);
    expect(modalEl()!.textContent).not.toContain(ui.loadError);
  });

  it('Escape cierra el modal y el foco vuelve a la casilla', async () => {
    const { root } = mount();
    const btn = tile(root, 2);
    btn.focus();
    btn.click();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain('Contenido del día 2'));
    modalEl()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(modalEl()).toBeNull();
    expect(document.activeElement).toBe(btn);
    expect(document.documentElement.classList.contains('has-modal')).toBe(false);
  });

  it('cerrar antes de ver la sorpresa no la marca como abierta', async () => {
    let release!: (d: DayContent) => void;
    vi.mocked(loadDay).mockImplementation(() => new Promise<DayContent>((r) => (release = r)));
    const { root, store } = mount();
    tile(root, 2).click();
    modalEl()!.querySelector<HTMLButtonElement>('.modal__close')!.click();
    release(makeDay(2));
    await new Promise((r) => setTimeout(r, 0));
    expect(store.openedDays().has(2)).toBe(false);
  });

  it('reabrir un día abierto no repite la secuencia ni vuelve a marcar', async () => {
    const store = createProgressStore(config.id, null);
    store.markOpened(1, new Date('2026-12-01T15:00:00Z'));
    const { root } = mount({ store });
    const spy = vi.spyOn(store, 'markOpened');
    tile(root, 1).click();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain('Contenido del día 1'));
    expect(modalEl()!.querySelector('.opening__skip')).toBeNull();
    expect(burstParticles).not.toHaveBeenCalled();
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('bloque pregunta dentro de la sorpresa', () => {
  const withQuestion = (day: number): DayContent =>
    makeDay(day, { title: `Título ${day}`, blocks: [{ type: 'question', question: '¿Me acompañas?', yesReply: 'Qué alegría', id: 'cena' }] });
  const yesBtn = (): HTMLButtonElement => modalEl()!.querySelector<HTMLButtonElement>('button.ask__opt--yes')!;

  it('guarda la respuesta en el progreso de ese día y la restaura al reabrir', async () => {
    vi.mocked(loadDay).mockImplementation(async (entry) => withQuestion(entry.day));
    const { root, store } = mount();
    tile(root, 2).click();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain('¿Me acompañas?'));
    expect(store.answer(2, 'cena')).toBeNull();
    yesBtn().click();
    expect(store.answer(2, 'cena')).toBe('yes');
    expect(store.answer(1, 'cena')).toBeNull();
    expect(yesBtn().getAttribute('aria-pressed')).toBe('true');

    modalEl()!.querySelector<HTMLButtonElement>('.modal__close')!.click();
    tile(root, 2).click();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain('¿Me acompañas?'));
    expect(yesBtn().getAttribute('aria-pressed')).toBe('true');
    expect(modalEl()!.querySelector('.ask__msg')!.textContent).toBe('Qué alegría');
  });

  it('muestra una respuesta guardada antes (otra sesión) y "Cambiar" la borra del progreso', async () => {
    vi.mocked(loadDay).mockImplementation(async (entry) => withQuestion(entry.day));
    const store = createProgressStore(config.id, null);
    store.markOpened(2, new Date('2026-12-02T12:00:00Z'));
    store.setAnswer(2, 'cena', 'no');
    const { root } = mount({ store });
    tile(root, 2).click();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain('¿Me acompañas?'));
    expect(modalEl()!.querySelector('button.ask__opt--no')!.getAttribute('aria-pressed')).toBe('true');
    modalEl()!.querySelector<HTMLButtonElement>('button.ask__change')!.click();
    expect(store.answer(2, 'cena')).toBeNull();
  });
});

describe('celebración al descubrir todo', () => {
  function allButLast(): { store: ProgressStore; days: number[] } {
    const store = createProgressStore(config.id, null);
    const days = Array.from({ length: 24 }, (_, i) => i + 1);
    for (const d of days.slice(0, 23)) store.markOpened(d, new Date('2026-12-20T12:00:00Z'));
    return { store, days };
  }

  it('abrir el último día pendiente llama a showCelebration una sola vez, al cerrar', async () => {
    clock.now = () => new Date('2026-12-26T12:00:00Z');
    const { store, days } = allButLast();
    const { root } = mount({ store, days });
    tile(root, 24).click();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain('Contenido del día 24'));
    expect(showCelebration).not.toHaveBeenCalled();
    modalEl()!.querySelector<HTMLButtonElement>('.modal__close')!.click();
    expect(showCelebration).toHaveBeenCalledTimes(1);
    expect(showCelebration).toHaveBeenCalledWith(config);
    expect(store.get().celebrated).toBe(true);

    // reabrir y cerrar de nuevo no la repite
    tile(root, 24).click();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain('Contenido del día 24'));
    modalEl()!.querySelector<HTMLButtonElement>('.modal__close')!.click();
    expect(showCelebration).toHaveBeenCalledTimes(1);
  });

  it('sin completar el calendario no hay celebración', async () => {
    const { root } = mount();
    tile(root, 2).click();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain('Contenido del día 2'));
    modalEl()!.querySelector<HTMLButtonElement>('.modal__close')!.click();
    expect(showCelebration).not.toHaveBeenCalled();
  });
});

describe('secuencia de apertura', () => {
  it('dibuja el escenario con botón Saltar y lanza 16 corazones y destellos', async () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    await playOpeningSequence(stage, 'gift', { reducedMotion: false, isFinal: false, day: 1 });
    expect(burstParticles).toHaveBeenCalledTimes(1);
    expect(vi.mocked(burstParticles).mock.calls[0]![1]).toMatchObject({ count: 16 });
  });

  it('con particles: false no lanza ninguna partícula', async () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    await playOpeningSequence(stage, 'gift', { reducedMotion: false, isFinal: false, day: 1, particles: false });
    expect(burstParticles).not.toHaveBeenCalled();
  });

  it('cumpleaños: su casilla alta, "Hoy es su día…", 40 partículas doradas y confeti', async () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    await playOpeningSequence(stage, 'birthday', { reducedMotion: false, isFinal: false, day: 21 });
    expect(stage.classList.contains('opening--birthday')).toBe(true);
    expect(stage.querySelector('.opening__tile.tile--birthday .art--cake svg')).not.toBeNull();
    expect(stage.querySelector('.opening__note')!.textContent).toBe(ui.birthdayOpening);
    expect(stage.querySelector('.opening__rays')).not.toBeNull();
    expect(vi.mocked(burstParticles).mock.calls[0]![1]).toMatchObject({ count: 40, gold: true });
    expect(confettiRain).toHaveBeenCalledTimes(1);
  });

  it('cumpleaños sin partículas: ni corazones ni confeti', async () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    await playOpeningSequence(stage, 'birthday', { reducedMotion: false, isFinal: false, day: 21, particles: false });
    expect(burstParticles).not.toHaveBeenCalled();
    expect(confettiRain).not.toHaveBeenCalled();
  });

  it('en el día final lanza 40 partículas doradas', async () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    await playOpeningSequence(stage, 'final', { reducedMotion: false, isFinal: true, day: 24 });
    expect(vi.mocked(burstParticles).mock.calls[0]![1]).toMatchObject({ count: 40, gold: true });
  });

  it('con movimiento reducido solo hay un fundido de 200 ms y ninguna partícula', async () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    await playOpeningSequence(stage, 'envelope', { reducedMotion: true, isFinal: false, day: 2 });
    expect(burstParticles).not.toHaveBeenCalled();
    expect(animateCalls.every((c) => c.duration <= 200)).toBe(true);
  });

  it('Saltar acorta la secuencia y no lanza partículas', async () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    // animaciones que no terminan solas: solo finish() las resuelve
    Element.prototype.animate = function animate() {
      let done!: () => void;
      const finished = new Promise<void>((r) => (done = r));
      return { finished, cancel() {}, finish: () => done() } as unknown as Animation;
    };
    const p = playOpeningSequence(stage, 'window', { reducedMotion: false, isFinal: false, day: 3 });
    const skip = stage.querySelector<HTMLButtonElement>('.opening__skip')!;
    expect(skip.textContent).toBe(ui.skip);
    skip.click();
    await p;
    expect(burstParticles).not.toHaveBeenCalled();
  });

  it('la duración total respeta el presupuesto (≤ 1.9 s; ≤ 3 s en el final)', () => {
    expect(openingDuration(false)).toBeLessThanOrEqual(1900);
    expect(openingDuration(true)).toBeLessThanOrEqual(3000);
    expect(openingDuration(true)).toBeGreaterThan(openingDuration(false));
  });

  it('los cinco diseños se dibujan con las piezas de la casilla', async () => {
    for (const variant of ['gift', 'envelope', 'window', 'tag', 'final'] as const) {
      const stage = document.createElement('div');
      document.body.append(stage);
      await playOpeningSequence(stage, variant, { reducedMotion: true, isFinal: variant === 'final', day: 7 });
      expect(stage.querySelector(`.tile--${variant} .tile__art .art`)).not.toBeNull();
      expect(stage.getAttribute('aria-hidden') ?? stage.querySelector('[aria-hidden="true"]')).toBeTruthy();
    }
  });
});

describe('modal', () => {
  it('bloquea el scroll mientras está abierto y devuelve el foco al cerrar', () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    const onClose = vi.fn();
    const m = openModal({ label: 'Prueba', content: document.createElement('div'), returnFocus: trigger, onClose });
    expect(m.el.getAttribute('aria-label')).toBe('Prueba');
    expect(document.documentElement.classList.contains('has-modal')).toBe(true);
    m.close();
    m.close(); // idempotente
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.documentElement.classList.contains('has-modal')).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });
});

describe('vista de la sorpresa', () => {
  const ctx = { day: 5, resolveMedia: (s: string) => s, openLightbox: vi.fn() };

  it('encabezado con Día N, título, subtítulo, bloques y la firma del día o la del calendario', () => {
    const el = renderSurprise(makeDay(5, { title: 'Nuestro primer viaje', subtitle: 'Un recuerdo', signature: 'Tuyo' }), { config, isFinal: false, ctx });
    expect(el.querySelector('.surprise__day')!.textContent).toBe('Día 5');
    expect(el.querySelector('.surprise__title')!.textContent).toBe('Nuestro primer viaje');
    expect(el.querySelector('.surprise__subtitle')!.textContent).toBe('Un recuerdo');
    expect(el.textContent).toContain('Hola 5');
    expect(el.querySelector('.surprise__signature')!.textContent).toBe('Tuyo');
    const sinFirma = renderSurprise(makeDay(5), { config, isFinal: false, ctx });
    expect(sinFirma.querySelector('.surprise__signature')!.textContent).toBe(config.signature);
    expect(el.classList.contains('surprise--final')).toBe(false);
  });

  it('el día final añade la cabecera de Navidad, la guirnalda y el borde de lámina', () => {
    const el = renderSurprise(makeDay(24), { config, isFinal: true, ctx });
    expect(el.classList.contains('surprise--final')).toBe(true);
    expect(el.querySelector('.surprise__christmas')!.textContent).toContain(config.messages.christmas);
    expect(el.querySelector('.surprise__garland')).not.toBeNull();
  });
});

describe('álbum', () => {
  function persistentStore(): ProgressStore {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    } as unknown as Storage;
    return createProgressStore(config.id, storage);
  }

  it('lista solo los días abiertos y desbloqueados, ordenados, con fecha de descubrimiento', () => {
    const store = persistentStore();
    store.markOpened(3, new Date('2026-12-03T15:00:00Z'));
    store.markOpened(1, new Date('2026-12-01T15:00:00Z'));
    store.markOpened(20, new Date('2026-12-01T15:00:00Z')); // manipulado: aún bloqueado
    const { app } = mount({ store, days: [1, 2, 3, 20] });
    const album = renderAlbum(app);
    const items = [...album.querySelectorAll<HTMLElement>('.memory')];
    expect(items.map((i) => i.dataset.day)).toEqual(['1', '3']);
    expect(items[0]!.textContent).toContain('Título 1');
    expect(items[0]!.textContent).toContain('Descubierto el 1 de diciembre');
    expect(items[1]!.textContent).toContain('Descubierto el 3 de diciembre');
    expect(album.textContent).not.toContain('Título 2');
    expect(album.textContent).not.toContain('Título 20');
    expect(album.querySelector('.album__celebrate')).toBeNull();
  });

  it('las Polaroids se inclinan de forma alterna dentro de ±2°', () => {
    const store = persistentStore();
    for (const d of [1, 2, 3]) store.markOpened(d, new Date('2026-12-03T15:00:00Z'));
    const { app } = mount({ store, days: [1, 2, 3] });
    const tilts = [...renderAlbum(app).querySelectorAll<HTMLElement>('.memory')].map((p) => parseFloat(p.style.getPropertyValue('--tilt')));
    expect(tilts).toHaveLength(3);
    for (const t of tilts) expect(Math.abs(t)).toBeLessThanOrEqual(2);
    expect(Math.sign(tilts[0]!)).not.toBe(Math.sign(tilts[1]!));
    expect(Math.sign(tilts[0]!)).toBe(Math.sign(tilts[2]!));
  });

  it('estado vacío con ui.emptyAlbum', () => {
    const { app } = mount();
    const album = renderAlbum(app);
    expect(album.textContent).toContain(ui.emptyAlbum);
    expect(album.querySelector('.memory')).toBeNull();
  });

  it('tocar una Polaroid reabre la sorpresa y el foco vuelve a ella', async () => {
    const store = persistentStore();
    store.markOpened(1, new Date('2026-12-01T15:00:00Z'));
    const { app, root } = mount({ store });
    app.navigate('album');
    const polaroid = root.querySelector<HTMLButtonElement>('.memory')!;
    polaroid.focus();
    polaroid.click();
    await vi.waitFor(() => expect(modalEl()!.textContent).toContain('Contenido del día 1'));
    modalEl()!.querySelector<HTMLButtonElement>('.modal__close')!.click();
    expect(document.activeElement).toBe(polaroid);
  });

  it('con todo descubierto aparece "Ver nuestra celebración" y abre la celebración', () => {
    clock.now = () => new Date('2026-12-26T12:00:00Z');
    const store = createProgressStore(config.id, null);
    const days = Array.from({ length: 24 }, (_, i) => i + 1);
    for (const d of days) store.markOpened(d, new Date('2026-12-20T12:00:00Z'));
    const { app } = mount({ store, days });
    const album = renderAlbum(app);
    const btn = album.querySelector<HTMLButtonElement>('.album__celebrate')!;
    expect(btn.textContent).toBe(ui.viewCelebration);
    btn.click();
    expect(showCelebration).toHaveBeenCalledTimes(1);
  });

  it('la ruta #/album usa el álbum real', () => {
    const store = persistentStore();
    store.markOpened(1, new Date('2026-12-01T15:00:00Z'));
    const { app, root } = mount({ store });
    app.navigate('album');
    expect(root.querySelector('.album')).not.toBeNull();
    expect(root.querySelectorAll('.memory')).toHaveLength(1);
  });
});

describe('música', () => {
  it('sin src no está disponible y toggle devuelve false', async () => {
    const store = createProgressStore(config.id, null);
    const music = createMusicController(null, store);
    expect(music.available).toBe(false);
    expect(music.isPlaying()).toBe(false);
    expect(await music.toggle()).toBe(false);
  });

  it('nunca suena sola, ni siquiera con prefs.music activada; suena al pulsar', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const store = createProgressStore(config.id, null);
    store.setPref('music', true);
    const music = createMusicController('media/music/nuestra.mp3', store);
    expect(music.available).toBe(true);
    expect(music.isPlaying()).toBe(false);
    expect(play).not.toHaveBeenCalled();
    const audio = document.querySelector('audio');
    expect(audio?.loop ?? true).toBe(true);

    expect(await music.toggle()).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
    expect(music.isPlaying()).toBe(true);
    expect(await music.toggle()).toBe(false);
    expect(music.isPlaying()).toBe(false);
    expect(store.get().prefs.music).toBe(false);
    pause.mockRestore();
    play.mockRestore();
  });

  it('si la reproducción falla: toast y false', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.reject(new Error('NotAllowedError')));
    const store = createProgressStore(config.id, null);
    const music = createMusicController('media/music/nuestra.mp3', store);
    expect(await music.toggle()).toBe(false);
    expect(music.isPlaying()).toBe(false);
    expect(document.querySelector('.toast')).not.toBeNull();
    play.mockRestore();
  });

  it('un segundo toggle mientras play() está pendiente termina detenida', async () => {
    let resolvePlay: () => void = () => {};
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => new Promise<void>((r) => (resolvePlay = r)));
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const store = createProgressStore(config.id, null);
    const music = createMusicController('media/music/nuestra.mp3', store);
    const first = music.toggle();
    const second = await music.toggle();
    expect(second).toBe(false);
    resolvePlay();
    expect(await first).toBe(false);
    expect(play).toHaveBeenCalledTimes(1);
    expect(music.isPlaying()).toBe(false);
    expect(pause).toHaveBeenCalled();
    expect(store.get().prefs.music).toBe(false);
    music.destroy();
    vi.restoreAllMocks();
  });

  it('un video o audio de una sorpresa que empieza a sonar pausa la música y no la reanuda', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const store = createProgressStore(config.id, null);
    const onStop = vi.fn();
    const music = createMusicController('media/music/nuestra.mp3', store, onStop);
    expect(await music.toggle()).toBe(true);
    expect(music.isPlaying()).toBe(true);

    const video = document.createElement('video');
    document.body.append(video);
    video.dispatchEvent(new Event('play'));
    expect(music.isPlaying()).toBe(false);
    expect(store.get().prefs.music).toBe(false);
    expect(onStop).toHaveBeenCalledTimes(1);

    video.dispatchEvent(new Event('pause'));
    video.dispatchEvent(new Event('ended'));
    expect(music.isPlaying()).toBe(false);

    // El 'play' del propio audio ambiente no se interpreta como un medio ajeno.
    expect(await music.toggle()).toBe(true);
    document.querySelector('audio')?.dispatchEvent(new Event('play'));
    expect(music.isPlaying()).toBe(true);
    music.destroy();
    expect(pause).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('el botón del encabezado conecta con el controlador y refleja el estado real', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    config.music = { src: 'media/music/nuestra.mp3', title: 'Nuestra canción' };
    const { root, store } = mount();
    store.setPref('music', true);
    const btn = root.querySelector<HTMLButtonElement>('[data-action="music"]')!;
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(play).not.toHaveBeenCalled();
    btn.click();
    await vi.waitFor(() => expect(btn.getAttribute('aria-pressed')).toBe('true'));
    expect(btn.getAttribute('aria-label')).toBe(ui.musicOff);
    vi.restoreAllMocks();
  });
});

describe('navegación inicial', () => {
  it('navigate("welcome", { replace: true }) no añade una entrada al historial', () => {
    const { app } = mount();
    const before = history.length;
    app.navigate('welcome', { replace: true });
    expect(history.length).toBe(before);
  });
});
