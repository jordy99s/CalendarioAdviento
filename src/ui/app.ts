import { loadManifest } from '../content/loader';
import type { CalendarConfig, Manifest } from '../content/types';
import { clock } from '../core/clock';
import { pickMessage } from '../core/messages';
import { startScheduler } from '../core/scheduler';
import { countDiscovered, getDayState, type DayState, type StateContext } from '../core/state';
import type { ProgressStore } from '../core/storage';
import { calendarDays, unlockInstant } from '../core/time';
import { createCalendarView, type CalendarView } from './calendar-view';
import { formatRemainingShort } from './countdown';
import { clear, h } from './dom';
import { mountLights, mountSnow } from './effects';
import { icon } from './icons';
import { createMusicController } from './music';
import { currentRoute, onRouteChange, setRoute, type Route } from './router';
import { ui } from './strings';
import { applyEffectsPreference, effectsEnabled } from './theme';
import { showToast } from './toast';
import { renderWelcome } from './welcome';

export interface AppController {
  refresh(): void;
  /** `replace` sustituye la entrada actual del historial en vez de añadir otra. */
  navigate(route: Route, opts?: { replace?: boolean }): void;
  /**
   * `trigger` es el elemento que lo originó: el modal le devuelve el foco al cerrarse.
   * Vuelve a comprobar el estado con `clock.now()`: un día bloqueado o pendiente nunca llega al gancho.
   */
  openDay(day: number, trigger?: HTMLElement | null): void;
  showCelebration(): void;
  /** Estado actual de un día (reloj, manifiesto, filtro del simulador y progreso). */
  getDayState(day: number): DayState;
  /** Sorpresas ya descubiertas (desbloqueadas, publicadas y abiertas). */
  discoveredCount(): number;
  setPublishedFilter(fn: ((day: number) => boolean) | null): void;
  readonly config: CalendarConfig;
  readonly store: ProgressStore;
  getManifest(): Manifest;
  setManifest(m: Manifest): void;
  /** Detiene el planificador y las escuchas (pruebas y recarga en caliente). */
  destroy(): void;
}

/** Ganchos que registra la Tarea 9 (modal de sorpresa, álbum, celebración final). */
export interface SurpriseHandlers {
  openDay(day: number, app: AppController, trigger?: HTMLElement | null): void;
  showCelebration(app: AppController): void;
  /** Dibuja la vista del álbum dentro de `container`; puede devolver su limpieza. */
  renderAlbum?(container: HTMLElement, app: AppController): (() => void) | void;
}

let handlers: SurpriseHandlers | null = null;

export function registerSurpriseHandlers(next: SurpriseHandlers | null): void {
  handlers = next;
}

export interface AppDeps {
  config: CalendarConfig;
  manifest: Manifest;
  store: ProgressStore;
}

/** El manifiesto se vuelve a pedir como mucho una vez por minuto. */
const MANIFEST_THROTTLE_MS = 60_000;
/** Mientras haya un día desbloqueado sin publicar, se vuelve a pedir el manifiesto como máximo cada 5 minutos. */
const MANIFEST_POLL_MS = 5 * 60_000;

export function createApp(root: HTMLElement, deps: AppDeps): AppController {
  const { config, store } = deps;
  let manifest = deps.manifest;
  let filter: ((day: number) => boolean) | null = null;
  let route: Route | null = null;
  let view: CalendarView | null = null;
  let albumCleanup: (() => void) | null = null;
  let warningDismissed = false;
  let stopLights: (() => void) | null = null;

  // --- piezas fijas del armazón ---------------------------------------------
  const noticeSlot = h('div', { class: 'notice-slot' });
  const content = h('div', { class: 'view' });

  const effectsBtn = h('button', {
    type: 'button',
    class: 'btn btn--icon',
    'data-action': 'effects',
    on: { click: () => toggleEffects() },
  });
  effectsBtn.append(icon('sparkle', { size: 20 }));

  const introLink = h(
    'a',
    { class: 'btn btn--icon', href: '#/bienvenida', 'data-action': 'intro', 'aria-label': ui.replayIntro, title: ui.replayIntro },
    icon('envelope', { size: 20 }),
  );

  const actions = h('div', { class: 'toolbar__actions' });
  // La música solo suena cuando ella pulsa el botón; `prefs.music` únicamente recuerda su última elección.
  const music = createMusicController(config.music.src, store, () => syncMusic());
  let musicBtn: HTMLButtonElement | null = null;
  if (music.available) {
    musicBtn = h('button', {
      type: 'button',
      class: 'btn btn--icon',
      'data-action': 'music',
      title: config.music.title || undefined,
      on: { click: () => void toggleMusic() },
    });
    actions.append(musicBtn);
  }
  actions.append(effectsBtn, introLink);

  const toolbar = h(
    'header',
    { class: 'container toolbar' },
    h('p', { class: 'hand toolbar__greeting' }, ui.forYou(config.herName)),
    actions,
  );

  const navLink = (r: Route, label: string, iconName: 'calendar' | 'album', href: string): HTMLAnchorElement =>
    h('a', { class: 'dock__item', href, dataset: { route: r } }, icon(iconName, { size: 20 }), label);
  const calendarLink = navLink('calendar', ui.calendar, 'calendar', '#/');
  const albumLink = navLink('album', ui.album, 'album', '#/album');
  const dock = h(
    'nav',
    { class: 'dock', 'aria-label': ui.navLabel },
    h('div', { class: 'dock__inner' }, calendarLink, albumLink),
  );

  const shell = h('div', { class: 'shell' }, noticeSlot, toolbar, content, dock);
  root.replaceChildren(shell);

  const stopSnow = config.effects.snow ? mountSnow(document.body, 14) : null;

  // --- acciones ----------------------------------------------------------------
  function toggleEffects(): void {
    const next = !store.get().prefs.effects;
    store.setPref('effects', next);
    applyEffectsPreference(effectsEnabled({ effects: next }));
    syncChrome();
  }

  async function toggleMusic(): Promise<void> {
    await music.toggle();
    syncMusic();
  }

  function syncMusic(): void {
    if (!musicBtn) return;
    const playing = music.isPlaying();
    if (musicBtn.dataset.playing === String(playing)) return;
    musicBtn.dataset.playing = String(playing);
    const label = playing ? ui.musicOff : ui.musicOn;
    musicBtn.setAttribute('aria-pressed', String(playing));
    musicBtn.setAttribute('aria-label', label);
    musicBtn.replaceChildren(icon(playing ? 'music' : 'musicOff', { size: 20 }));
  }

  function syncChrome(): void {
    syncMusic();
    const on = store.get().prefs.effects;
    effectsBtn.setAttribute('aria-pressed', String(on));
    const label = on ? ui.effectsOff : ui.effectsOn;
    effectsBtn.setAttribute('aria-label', label);
    effectsBtn.title = label;
    for (const link of [calendarLink, albumLink]) {
      if (link.dataset.route === route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }

    // Aviso discreto cuando el navegador no deja guardar el progreso (descartable, solo en memoria).
    const showWarning = route !== 'welcome' && !store.persistent && !warningDismissed;
    if (showWarning && !noticeSlot.firstChild) {
      noticeSlot.append(
        h(
          'div',
          { class: 'notice', role: 'note' },
          h('p', { class: 'notice__text' }, ui.storageWarning),
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn--icon notice__close',
              'aria-label': ui.dismiss,
              on: {
                click: () => {
                  warningDismissed = true;
                  syncChrome();
                },
              },
            },
            icon('close', { size: 18 }),
          ),
        ),
      );
    } else if (!showWarning) {
      clear(noticeSlot);
    }
  }

  function renderAlbumRoute(): HTMLElement {
    // Con el álbum real registrado (Tarea 9) el gancho dibuja la página; sin él queda el marcador.
    if (handlers?.renderAlbum) {
      const host = h('div', { class: 'album-route' });
      const cleanup = handlers.renderAlbum(host, controller);
      if (typeof cleanup === 'function') albumCleanup = cleanup;
      return host;
    }
    return h(
      'section',
      { class: 'album-placeholder container' },
      h('h1', { class: 'album-placeholder__title' }, ui.album),
      h('div', { class: 'rule', role: 'presentation' }, icon('heartFilled', { size: 14 })),
      h('p', { class: 'subtitle' }, ui.emptyAlbum),
    );
  }

  function show(next: Route): void {
    if (route === next && content.firstChild) return;
    const first = route === null;
    albumCleanup?.();
    albumCleanup = null;
    view = null;
    route = next;
    clear(content);

    const welcome = next === 'welcome';
    document.documentElement.classList.toggle('is-welcome', welcome);
    document.body.classList.toggle('has-dock', !welcome);
    shell.dataset.route = next;
    toolbar.hidden = welcome;
    dock.hidden = welcome;

    // La guirnalda de luces es del calendario y del álbum; la bienvenida va sobre borgoña y sin ella.
    if (welcome || !config.effects.lights) {
      stopLights?.();
      stopLights = null;
    } else if (!stopLights) {
      stopLights = mountLights(document.body, 10);
    }

    if (welcome) {
      content.append(
        renderWelcome(config, {
          onStart: () => {
            store.setIntroSeen(true);
            controller.navigate('calendar');
          },
        }),
      );
    } else if (next === 'album') {
      content.append(renderAlbumRoute());
    } else {
      view = createCalendarView({
        config,
        store,
        getManifest: () => manifest,
        getPublishedFilter: () => filter,
        onOpenDay: (day, trigger) => controller.openDay(day, trigger),
      });
      content.append(view.el);
    }
    syncChrome();
    if (!first) document.documentElement.scrollTop = 0;
  }

  function stateContext(now: Date): StateContext {
    const published = new Set<number>();
    for (const e of manifest.days) if (!filter || filter(e.day)) published.add(e.day);
    return { now, config, published, opened: store.openedDays() };
  }

  function refresh(): void {
    syncChrome();
    view?.update(clock.now());
  }

  // Los días que se publican con la página abierta aparecen sin recargar. Los fallos son silenciosos.
  let lastManifestFetch = Date.now();
  let fetchingManifest = false;
  let destroyed = false;
  /** `force` (desbloqueo) salta el límite de un minuto; la guarda contra solapes se mantiene. */
  async function refreshManifest(force = false, minGapMs = MANIFEST_THROTTLE_MS): Promise<void> {
    const at = Date.now();
    if (destroyed || fetchingManifest) return;
    if (!force && at - lastManifestFetch < minGapMs) return;
    lastManifestFetch = at;
    fetchingManifest = true;
    try {
      const fresh = await loadManifest();
      // Un manifiesto vacío cuando ya había días suele ser un 404 transitorio del despliegue: se ignora.
      if (!destroyed && !(fresh.days.length === 0 && manifest.days.length > 0)) controller.setManifest(fresh);
    } catch {
      /* sin red o JSON dañado: se conserva el manifiesto anterior */
    } finally {
      fetchingManifest = false;
    }
  }
  const onVisible = (): void => {
    if (document.visibilityState === 'visible') void refreshManifest();
  };
  document.addEventListener('visibilitychange', onVisible);

  /** ¿Hay algún día ya desbloqueado cuya sorpresa aún no está publicada? */
  function hasPendingDay(now: Date): boolean {
    const ctx = stateContext(now);
    return calendarDays(config).some((d) => getDayState(d, ctx) === 'pending');
  }

  // --- planificador, almacenamiento y rutas --------------------------------------
  const stopScheduler = startScheduler({
    now: () => clock.now(),
    config,
    onTick: (now) => {
      view?.tick(now);
      if (document.visibilityState === 'hidden' || Date.now() - lastManifestFetch < MANIFEST_POLL_MS) return;
      if (hasPendingDay(now)) void refreshManifest(false, MANIFEST_POLL_MS);
    },
    onUnlock: (now) => {
      const before = new Set(view?.availableDays() ?? []);
      view?.update(now);
      syncChrome();
      // Solo se celebra una sorpresa que de verdad se puede abrir (no un día aún sin publicar).
      const fresh = [...(view?.availableDays() ?? [])].some((d) => !before.has(d));
      if (fresh) showToast(ui.newSurprise, { duration: 6000 });
      void refreshManifest(true);
    },
  });
  const unsubscribeStore = store.subscribe(() => refresh());
  const stopRoutes = onRouteChange((r) => show(r));

  const controller: AppController = {
    config,
    store,
    refresh,
    navigate(r, opts) {
      setRoute(r, { replace: opts?.replace ?? (route === 'welcome' && r === 'calendar') });
      show(r);
    },
    openDay(day, trigger) {
      // Defensa en profundidad: el álbum, el hash o la consola no deben abrir un día bloqueado o pendiente.
      const now = clock.now();
      if (!calendarDays(config).includes(day)) {
        showToast(ui.openSoon);
        return;
      }
      const state = getDayState(day, stateContext(now));
      if (state === 'locked') {
        showToast(pickMessage(config.messages.locked, day), {
          detail: `${ui.unlocksIn} ${formatRemainingShort(unlockInstant(day, config).getTime() - now.getTime())}`,
        });
        return;
      }
      if (state === 'pending') {
        showToast(pickMessage(config.messages.pending, day));
        return;
      }
      if (handlers) handlers.openDay(day, controller, trigger ?? null);
      else showToast(ui.openSoon);
    },
    getDayState: (day) => getDayState(day, stateContext(clock.now())),
    discoveredCount: () => countDiscovered(stateContext(clock.now())),
    showCelebration() {
      handlers?.showCelebration(controller);
    },
    setPublishedFilter(fn) {
      filter = fn;
      refresh();
    },
    getManifest: () => manifest,
    setManifest(m) {
      manifest = m;
      refresh();
    },
    destroy() {
      destroyed = true;
      document.removeEventListener('visibilitychange', onVisible);
      music.destroy();
      stopScheduler();
      unsubscribeStore();
      stopRoutes();
      stopLights?.();
      stopSnow?.();
      albumCleanup?.();
    },
  };

  show(currentRoute());
  return controller;
}
