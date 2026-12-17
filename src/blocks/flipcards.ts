/**
 * Bloque "tarjetas que se voltean": una rejilla de tarjetas boca abajo; al tocar una, gira y muestra
 * su reverso (otra vez la regresa). Cuenta cuántas ha descubierto y, si hay `doneText`, lo muestra al
 * descubrirlas todas. No se guarda nada: al reabrir el día vuelven a estar boca abajo, para jugar otra vez.
 * Todo el texto entra por `h()` como texto; la cara oculta lleva aria-hidden para que el lector de
 * pantalla lea solo la que se ve.
 */
import { h } from '../ui/dom';
import { fail, registerBlock } from './core';

const HINT = 'Tóqueme';

registerBlock('flipcards', (block, ctx) => {
  const list = Array.isArray(block.cards) ? block.cards : [];
  if (list.length === 0) fail('Las tarjetas necesitan al menos una tarjeta');

  const seen = new Set<number>();
  const progress = h('p', { class: 'flipcards__progress', 'aria-live': 'polite' });
  const done = block.doneText?.trim() ? h('p', { class: 'flipcards__done foil-text' }, block.doneText) : null;
  if (done) done.hidden = true;

  const el = h('section', { class: 'block block--flipcards flipcards' });

  function update(): void {
    progress.textContent = `${seen.size} de ${list.length}`;
    if (seen.size === list.length) {
      el.setAttribute('data-done', '');
      if (done) done.hidden = false;
    }
  }

  const items = list.map((card, i) => {
    const front = h(
      'span',
      { class: 'flipcard__face flipcard__front' },
      card.image
        ? h('img', { src: ctx.resolveMedia(card.image), alt: card.alt || '', loading: 'lazy', decoding: 'async' })
        : null,
      h('span', { class: 'flipcard__text' }, card.front),
      h('span', { class: 'flipcard__hint', 'aria-hidden': 'true' }, HINT),
    );
    const back = h('span', { class: 'flipcard__face flipcard__back', 'aria-hidden': 'true' }, h('span', { class: 'flipcard__text' }, card.back));
    const button = h(
      'button',
      { type: 'button', class: card.image ? 'flipcard flipcard--photo' : 'flipcard', 'aria-pressed': 'false', style: `--i:${i}` },
      h('span', { class: 'flipcard__inner' }, front, back),
    );
    button.addEventListener('click', () => {
      const flipped = !button.classList.contains('is-flipped');
      button.classList.toggle('is-flipped', flipped);
      button.setAttribute('aria-pressed', String(flipped));
      if (flipped) {
        front.setAttribute('aria-hidden', 'true');
        back.removeAttribute('aria-hidden');
        seen.add(i);
        update();
      } else {
        back.setAttribute('aria-hidden', 'true');
        front.removeAttribute('aria-hidden');
      }
    });
    return h('li', {}, button);
  });

  el.append(
    ...([
      block.title?.trim() ? h('h3', { class: 'flipcards__title' }, block.title) : null,
      block.intro?.trim() ? h('p', { class: 'flipcards__intro' }, block.intro) : null,
      h('ul', { class: `flipcards__grid${list.length === 1 ? ' flipcards__grid--single' : ''}` }, ...items),
      progress,
      done,
    ] as Array<HTMLElement | null>).filter((n): n is HTMLElement => n !== null),
  );
  update();
  return el;
});
