import type { CalendarConfig, Manifest, ManifestEntry } from '../content/types';
import { clock } from '../core/clock';
import { pickMessage, secondaryMessageForVisit } from '../core/messages';
import { countDiscovered, getDayState, orderedDays, totalDays, type DayState, type StateContext } from '../core/state';
import { formatLongDate, lastDay, unlockInstant } from '../core/time';
import type { ProgressStore } from '../core/storage';
import { createCountdown, formatRemainingShort } from './countdown';
import { h } from './dom';
import { icon } from './icons';
import { createProgress } from './progress';
import { ui } from './strings';
import { nudge, renderTile, tileVariant } from './tile';
import { showToast } from './toast';

export interface CalendarViewDeps {
  config: CalendarConfig;
  store: ProgressStore;
  getManifest: () => Manifest;
  /** Filtro de días publicados (simulador de desarrollo). */
  getPublishedFilter: () => ((day: number) => boolean) | null;
  /** Casilla disponible o abierta: la app decide qué hacer (Tarea 9). */
  onOpenDay: (day: number, trigger: HTMLElement) => void;
}

export interface CalendarView {
  readonly el: HTMLElement;
  /** Recalcula estados, progreso y cabecera. */
  update(now: Date): void;
  /** Cada segundo: contador y, al cambiar el minuto, las etiquetas de tiempo restante. */
  tick(now: Date): void;
  /** Días disponibles (desbloqueados, publicados y sin abrir) tras la última actualización. */
  availableDays(): ReadonlySet<number>;
}

const capitalize = (s: string): string => (s ? s.charAt(0).toLocaleUpperCase('es') + s.slice(1) : s);

export function createCalendarView(deps: CalendarViewDeps): CalendarView {
  const { config, store } = deps;
  const days = orderedDays(config);
  const final = lastDay(config);

  // --- cabecera -----------------------------------------------------------
  const date = h('p', { class: 'calendar__date' });
  const note = h('p', { class: 'hand calendar__note' }, secondaryMessageForVisit(config, store.get().visits));
  const hero = h(
    'header',
    { class: 'calendar__hero' },
    h('h1', { class: 'display calendar__title' }, config.title),
    h('div', { class: 'rule', role: 'presentation' }, icon('heartFilled', { size: 14 })),
    h('p', { class: 'subtitle calendar__subtitle' }, config.subtitle),
    date,
    note,
  );
  note.hidden = note.textContent === '';

  // --- progreso y contador ------------------------------------------------
  const progress = createProgress();
  const countdown = createCountdown(config);
  const status = h('section', { class: 'paper calendar__status' }, progress.el, countdown.el);

  // --- rejilla --------------------------------------------------------------
  const tiles = new Map<number, HTMLButtonElement>();
  const grid = h('ul', { class: 'grid', 'aria-label': ui.calendar });
  for (const day of days) {
    const cell = day === final ? 'grid__cell grid__cell--final' : tileVariant(day, config) === 'birthday' ? 'grid__cell grid__cell--birthday' : 'grid__cell';
    grid.append(h('li', { class: cell, dataset: { day: String(day) } }));
  }

  const el = h('section', { class: 'container calendar' }, hero, status, grid);

  let lockedTaps = 0;
  let available = new Set<number>();
  let lastMinute = -1;

  function context(now: Date): StateContext {
    const filter = deps.getPublishedFilter();
    const published = new Set<number>();
    for (const e of deps.getManifest().days) if (!filter || filter(e.day)) published.add(e.day);
    return { now, config, published, opened: store.openedDays() };
  }

  function entries(): Map<number, ManifestEntry> {
    return new Map(deps.getManifest().days.map((e) => [e.day, e]));
  }

  function activate(day: number, trigger: HTMLElement): void {
    const now = clock.now();
    const state = getDayState(day, context(now));
    if (state === 'locked') {
      nudge(trigger);
      const remaining = unlockInstant(day, config).getTime() - now.getTime();
      showToast(pickMessage(config.messages.locked, lockedTaps++), {
        detail: `${ui.unlocksIn} ${formatRemainingShort(remaining)}`,
      });
    } else if (state === 'pending') {
      showToast(pickMessage(config.messages.pending, day));
    } else {
      deps.onOpenDay(day, trigger);
    }
  }

  /** Reutiliza el botón existente: así el foco y el disparador de un modal abierto siguen vivos. */
  function patch(old: HTMLButtonElement, fresh: HTMLButtonElement): void {
    old.className = fresh.className;
    for (const name of old.getAttributeNames()) if (name !== 'class') old.removeAttribute(name);
    for (const name of fresh.getAttributeNames()) if (name !== 'class') old.setAttribute(name, fresh.getAttribute(name)!);
    old.replaceChildren(...Array.from(fresh.childNodes));
  }

  function syncTiles(now: Date): void {
    const ctx = context(now);
    const byDay = entries();
    const nextAvailable = new Set<number>();
    for (const day of days) {
      const state: DayState = getDayState(day, ctx);
      if (state === 'available') nextAvailable.add(day);
      const fresh = renderTile(day, state, {
        variant: tileVariant(day, config),
        // Solo las casillas abiertas leen el manifiesto (spec §8, regla 9).
        entry: state === 'opened' ? byDay.get(day) : undefined,
        openedAt: state === 'opened' ? store.openedAt(day) : null,
        config,
        now,
        onActivate: activate,
      });
      const old = tiles.get(day);
      if (!old) {
        tiles.set(day, fresh);
        grid.querySelector(`li[data-day="${day}"]`)?.append(fresh);
      } else if (old.dataset.sig !== fresh.dataset.sig) {
        patch(old, fresh);
      }
    }
    available = nextAvailable;
    progress.update(countDiscovered(ctx), totalDays(config));
  }

  function syncHeader(now: Date): void {
    const text = capitalize(formatLongDate(now, config));
    if (date.textContent !== text) date.textContent = text;
  }

  function update(now: Date): void {
    syncHeader(now);
    syncTiles(now);
    countdown.update(now);
    lastMinute = Math.floor(now.getTime() / 60_000);
  }

  function tick(now: Date): void {
    countdown.update(now);
    const minute = Math.floor(now.getTime() / 60_000);
    if (minute !== lastMinute) {
      lastMinute = minute;
      syncHeader(now);
      syncTiles(now);
    }
  }

  update(clock.now());
  return { el, update, tick, availableDays: () => available };
}
