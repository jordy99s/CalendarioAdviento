import type { CalendarConfig, Manifest } from '../content/types';
import { clock } from '../core/clock';
import { startScheduler } from '../core/scheduler';
import type { ProgressStore } from '../core/storage';
import { createCalendarView, type CalendarView } from './calendar-view';
import { clear, h } from './dom';
import { mountLights, mountSnow } from './effects';
import { icon } from './icons';
import { currentRoute, onRouteChange, setRoute, type Route } from './router';
import { ui } from './strings';
import { applyEffectsPreference, effectsEnabled } from './theme';
import { showToast } from './toast';
import { renderWelcome } from './welcome';

export interface AppController {
  refresh(): void;
  navigate(route: Route): void;
  /** `trigger` es el elemento que lo originó: el modal le devuelve el foco al cerrarse. */
  openDay(day: number, trigger?: HTMLElement | null): void;
  showCelebration(): void;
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
  if (config.music.src) {
    // La reproducción la conecta la Tarea 9; aquí solo vive el botón.
    const musicOn = store.get().prefs.music;
    actions.append(
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn--icon',
          'data-action': 'music',
          'aria-pressed': String(musicOn),
          'aria-label': musicOn ? ui.musicOff : ui.musicOn,
          title: config.music.title || undefined,
        },
        icon(musicOn ? 'music' : 'musicOff', { size: 20 }),
      ),
    );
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

  function syncChrome(): void {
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

  function renderAlbumPlaceholder(): HTMLElement {
    const section = h(
      'section',
      { class: 'album-placeholder container' },
      h('h1', { class: 'album-placeholder__title' }, ui.album),
      h('div', { class: 'rule', role: 'presentation' }, icon('heartFilled', { size: 14 })),
      h('p', { class: 'subtitle' }, ui.emptyAlbum),
    );
    if (handlers?.renderAlbum) {
      const cleanup = handlers.renderAlbum(section, controller);
      if (typeof cleanup === 'function') albumCleanup = cleanup;
    }
    return section;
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
      content.append(renderAlbumPlaceholder());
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

  function refresh(): void {
    syncChrome();
    view?.update(clock.now());
  }

  // --- planificador, almacenamiento y rutas --------------------------------------
  const stopScheduler = startScheduler({
    now: () => clock.now(),
    config,
    onTick: (now) => view?.tick(now),
    onUnlock: (now) => {
      const before = new Set(view?.availableDays() ?? []);
      view?.update(now);
      syncChrome();
      // Solo se celebra una sorpresa que de verdad se puede abrir (no un día aún sin publicar).
      const fresh = [...(view?.availableDays() ?? [])].some((d) => !before.has(d));
      if (fresh) showToast(ui.newSurprise, { duration: 6000 });
    },
  });
  const unsubscribeStore = store.subscribe(() => refresh());
  const stopRoutes = onRouteChange((r) => show(r));

  const controller: AppController = {
    config,
    store,
    refresh,
    navigate(r) {
      setRoute(r, { replace: route === 'welcome' && r === 'calendar' });
      show(r);
    },
    openDay(day, trigger) {
      if (handlers) handlers.openDay(day, controller, trigger ?? null);
      else showToast(ui.openSoon);
    },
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
