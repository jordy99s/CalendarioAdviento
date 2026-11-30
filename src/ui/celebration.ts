/**
 * Celebración final: capa a pantalla completa con una lluvia de corazones de unos 4 s
 * (quietos con movimiento reducido o efectos apagados), el mensaje de cierre y la firma.
 */
import type { CalendarConfig } from '../content/types';
import { h } from './dom';
import { icon } from './icons';
import { openModal } from './modal';
import { ui } from './strings';
import { prefersReducedMotion } from './theme';

const HEARTS = 44;
const RAIN_MS = 4000;
const rand = (min: number, max: number): number => min + Math.random() * (max - min);

function rain(still: boolean): HTMLElement {
  const layer = h('div', { class: 'celebration__rain', 'aria-hidden': 'true' });
  const count = still ? 14 : HEARTS;
  for (let i = 0; i < count; i++) {
    const heart = h('span', { class: `celebration__heart${i % 5 === 4 ? ' celebration__heart--gold' : ''}` }, icon(i % 7 === 6 ? 'sparkle' : 'heartFilled', { size: 16 }));
    const dur = rand(2300, 3300);
    heart.style.cssText = [
      `--x:${(((i + rand(0.1, 0.9)) / count) * 100).toFixed(1)}%`,
      `--s:${rand(14, 30).toFixed(0)}px`,
      `--dur:${dur.toFixed(0)}ms`,
      // todas terminan antes de RAIN_MS: empiezan escalonadas en el primer segundo y medio
      `--delay:${Math.min(rand(0, 1600), RAIN_MS - dur - 100).toFixed(0)}ms`,
      `--drift:${rand(-40, 40).toFixed(0)}px`,
      `--rot:${rand(-35, 35).toFixed(0)}deg`,
      `--y:${rand(8, 78).toFixed(0)}%`,
    ].join(';');
    layer.append(heart);
  }
  return layer;
}

/** Muestra la celebración; la promesa se resuelve cuando ella la cierra. */
export function showCelebration(config: CalendarConfig): Promise<void> {
  return new Promise<void>((resolve) => {
    const still = prefersReducedMotion() || document.documentElement.dataset.effects === 'off';
    const close = h('button', { type: 'button', class: 'btn btn--hand celebration__close', on: { click: () => modal.close() } }, ui.close);
    const content = h(
      'div',
      { class: 'celebration__card' },
      h('span', { class: 'seal seal--lg celebration__seal', 'aria-hidden': 'true' }, icon('heartFilled')),
      h('h2', { class: 'celebration__title' }, config.messages.allOpened.title),
      h('div', { class: 'rule', role: 'presentation' }, icon('heartFilled', { size: 14 })),
      h('p', { class: 'celebration__message' }, config.messages.allOpened.message),
      h('p', { class: 'hand celebration__signature' }, config.signature),
      close,
    );
    const body = h('div', { class: 'celebration__stage' }, config.effects.particles ? rain(still) : null, content);
    const modal = openModal({
      label: ui.celebrationLabel,
      className: 'celebration',
      content: body,
      returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      onClose: () => resolve(),
    });
    close.focus({ preventScroll: true });
  });
}
