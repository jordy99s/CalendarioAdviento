/**
 * Orquesta abrir una sorpresa: modal, secuencia de la primera vez, carga, reapertura,
 * error con "Reintentar" y la celebración al descubrir la última. Es lo que la app
 * registra con `registerSurpriseHandlers` (main.ts).
 *
 * Primera vez:  Promise.all(secuencia, loadDay) → renderSurprise → markOpened → refresh.
 * Reapertura:   sin secuencia, transición de 250 ms (escala 0.98 → 1).
 * Un día solo se marca como abierto cuando ella ya lo está viendo: si cierra antes, o si
 * la carga falla, la casilla sigue disponible.
 */
import { renderAlbum } from './album';
import type { AppController, SurpriseHandlers } from './app';
import { loadDay, resolveMediaUrl } from '../content/loader';
import type { DayContent } from '../content/types';
import { clock } from '../core/clock';
import { lastDay } from '../core/time';
import { totalDays } from '../core/state';
import { h } from './dom';
import { icon } from './icons';
import { openLightbox } from './lightbox';
import { openModal } from './modal';
import { enterContent, leaveStage, playOpeningSequence } from './opening';
import { showCelebration } from './celebration';
import { ui } from './strings';
import { prefersReducedMotion } from './theme';
import { renderSurprise } from './surprise-view';
import { tileVariant } from './tile';

type Loaded = { ok: true; value: DayContent } | { ok: false };

/** Movimiento reducido del sistema o "Reducir efectos" de ella: todo se vuelve un fundido. */
function reducedMotion(): boolean {
  return prefersReducedMotion() || document.documentElement.dataset.effects === 'off';
}

function runOpenDay(day: number, app: AppController, trigger: HTMLElement | null): void {
  if (document.querySelector('dialog.surprise-modal')) return; // ya hay una sorpresa abierta
  const { config, store } = app;
  const state = app.getDayState(day);
  if (state !== 'available' && state !== 'opened') return; // el controlador ya lo filtró; aquí también
  const entry = app.getManifest().days.find((e) => e.day === day);
  if (!entry) return;

  const isFinal = day === lastDay(config);
  const variant = tileVariant(day, config);
  const reduce = reducedMotion();
  let first = state === 'available'; // sigue siendo true hasta que se marca como abierto
  let played = false;
  let closed = false;

  const host = h('div', { class: 'surprise-host' });
  const modal = openModal({
    label: ui.surpriseLabel(day),
    className: isFinal ? 'surprise-modal surprise-modal--final' : 'surprise-modal',
    content: host,
    returnFocus: trigger,
    onClose: () => {
      closed = true;
      app.refresh(); // el progreso recupera su rebote ahora que el modal ya no tapa la casilla
      celebrateIfComplete(app);
    },
  });
  const phase = (value: 'stage' | 'reading'): void => {
    modal.el.dataset.phase = value;
  };

  const load = (): Promise<Loaded> =>
    loadDay(entry).then(
      (value): Loaded => ({ ok: true, value }),
      (): Loaded => ({ ok: false }),
    );

  function showLoading(): void {
    phase('reading');
    host.replaceChildren(
      h('div', { class: 'surprise-wait', role: 'status' }, h('span', { class: 'surprise-wait__heart' }, icon('heartFilled', { size: 28 })), h('p', { class: 'sr-only' }, ui.loading)),
    );
  }

  function showError(): void {
    phase('reading');
    const retry = h('button', { type: 'button', class: 'btn', on: { click: () => void attempt() } }, ui.retry);
    host.replaceChildren(
      h(
        'div',
        { class: 'surprise-error', role: 'alert' },
        h('span', { class: 'seal surprise-error__seal', 'aria-hidden': 'true' }, icon('heartFilled')),
        h('p', { class: 'surprise-error__title' }, ui.loadError),
        h('p', { class: 'surprise-error__hint' }, ui.loadErrorHint),
        retry,
      ),
    );
    retry.focus({ preventScroll: true });
  }

  function reveal(content: DayContent, mode: 'rise' | 'settle'): void {
    const view = renderSurprise(content, {
      config,
      isFinal,
      ctx: {
        day,
        resolveMedia: resolveMediaUrl,
        openLightbox,
        timeZone: config.timezone,
        // La respuesta a una pregunta se guarda en el progreso de ella, por día.
        answers: { get: (id) => store.answer(day, id), set: (id, value) => store.setAnswer(day, id, value) },
        answerOf: (otherDay, id) => store.answer(otherDay, id),
      },
    });
    phase('reading');
    host.replaceChildren(view);
    host.closest<HTMLElement>('.modal__scroll')?.scrollTo?.({ top: 0 });
    enterContent(view, mode, { reducedMotion: reduce, isFinal });
    view.focus({ preventScroll: true }); // el botón "Saltar" ya no existe: el foco sigue dentro del modal
  }

  function commit(): void {
    store.markOpened(day, clock.now());
    first = false;
    app.refresh();
  }

  async function attempt(): Promise<void> {
    const loading = load();

    if (first && !played) {
      phase('stage');
      const stage = h('div', { class: 'opening-stage' });
      host.replaceChildren(stage);
      const sequence = playOpeningSequence(stage, variant, { reducedMotion: reduce, isFinal, day, particles: config.effects.particles }).catch(() => undefined);
      const [, result] = await Promise.all([sequence, loading]);
      played = true;
      if (closed) return;
      if (!result.ok) return showError();
      await leaveStage(stage, isFinal);
      if (closed) return;
      reveal(result.value, 'rise');
      commit();
      return;
    }

    showLoading();
    const result = await loading;
    if (closed) return;
    if (!result.ok) return showError();
    reveal(result.value, first ? 'rise' : 'settle');
    if (first) commit();
  }

  void attempt();
}

/** Al cerrar la última sorpresa descubierta llega la celebración, una sola vez. */
function celebrateIfComplete(app: AppController): void {
  const { store, config } = app;
  if (store.get().celebrated) return;
  if (app.discoveredCount() < totalDays(config)) return;
  store.setCelebrated(true);
  void showCelebration(config);
}

export function createSurpriseHandlers(): SurpriseHandlers {
  return {
    openDay: runOpenDay,
    showCelebration: (app) => void showCelebration(app.config),
    renderAlbum: (container, app) => {
      container.replaceChildren(renderAlbum(app));
    },
  };
}
