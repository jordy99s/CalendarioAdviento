import type { CalendarConfig } from '../content/types';
import { h } from './dom';
import { icon } from './icons';
import { ui } from './strings';
import { effectsEnabled } from './theme';

export interface WelcomeOptions {
  onStart: () => void;
  /** Para los tests y el modo sin movimiento: la carta aparece ya abierta. */
  instant?: boolean;
}

/**
 * Sobre con sello de cera que se abre solo (la solapa gira en rotateX ~900 ms) y deja
 * paso a una carta en papel crema. Con movimiento reducido o efectos apagados la carta
 * ya aparece abierta. Tocar el sobre salta la animación.
 */
export function renderWelcome(config: CalendarConfig, opts: WelcomeOptions): HTMLElement {
  const { welcome } = config;
  const instant =
    opts.instant ?? (!effectsEnabled({ effects: document.documentElement.dataset.effects !== 'off' }));

  const envelope = h(
    'div',
    { class: 'envelope', 'aria-hidden': 'true' },
    h('i', { class: 'envelope__back' }),
    h('i', { class: 'envelope__note' }),
    h('i', { class: 'envelope__front' }),
    h(
      'span',
      { class: 'envelope__flap' },
      h('i', { class: 'envelope__flap-out' }),
      h('i', { class: 'envelope__flap-in' }),
      h('span', { class: 'seal envelope__seal' }, icon('heartFilled')),
    ),
    h('p', { class: 'hand envelope__to' }, ui.forYou(config.herName)),
  );

  const button = h('button', { type: 'button', class: 'btn missive__button', on: { click: () => opts.onStart() } }, welcome.button);

  const letter = h(
    'article',
    { class: 'paper missive' },
    h('span', { class: 'seal missive__seal', 'aria-hidden': 'true' }, icon('heartFilled')),
    h('h1', { class: 'missive__title', id: 'welcome-title' }, welcome.title),
    h('p', { class: 'subtitle missive__subtitle' }, welcome.subtitle),
    h('div', { class: 'rule', role: 'presentation' }, icon('heartFilled', { size: 12 })),
    h('div', { class: 'missive__body' }, ...welcome.paragraphs.map((p) => h('p', {}, p))),
    h('p', { class: 'hand missive__signoff' }, welcome.signoff),
    h('div', { class: 'missive__actions' }, button),
  );

  const stage = h('div', { class: 'welcome__stage' }, envelope, letter);
  const root = h('section', { class: instant ? 'welcome is-done' : 'welcome', 'aria-labelledby': 'welcome-title' }, stage);

  if (!instant) {
    // Mientras la carta no es visible tampoco debe recibir el foco del teclado.
    letter.inert = true;
    let finished = false;
    const finish = (): void => {
      if (finished) return;
      finished = true;
      letter.inert = false;
      root.classList.add('is-done');
      window.clearTimeout(fallback);
    };
    const fallback = window.setTimeout(finish, 4200);
    letter.addEventListener('animationend', (e) => {
      if (e.target === letter) finish();
    });
    envelope.addEventListener('click', finish);
    stage.addEventListener('pointerdown', (e) => {
      if (e.target === stage) finish();
    });
  }

  return root;
}
