/**
 * Bloque "cupón": un vale con un botón "Canjear" que queda inhabilitado al usarlo.
 * El canje se guarda con el mismo mecanismo que las respuestas (`ctx.answers`, valor 'yes'),
 * así que vive solo en el navegador de ella.
 */
import { DEFAULT_COUPON_ID, isAnswerId } from '../content/answer-id';
import { h } from '../ui/dom';
import { fail, registerBlock } from './core';

const DEFAULT_BUTTON = 'Canjear';
const REDEEMED_BUTTON = 'Canjeado';
const DEFAULT_REPLY = 'Cupón canjeado';

registerBlock('coupon', (block, ctx) => {
  if (typeof block.title !== 'string' || block.title.trim() === '') fail('Cupón sin título');
  const rawId = block.id;
  if (rawId !== undefined && rawId !== null && !isAnswerId(rawId)) fail('Identificador de cupón no válido');
  const id = rawId ?? DEFAULT_COUPON_ID;

  const button = h('button', { type: 'button', class: 'btn coupon__redeem' }, block.buttonLabel?.trim() || DEFAULT_BUTTON);
  const status = h('p', { class: 'coupon__status', 'aria-live': 'polite', tabindex: '-1' });

  const el = h(
    'section',
    { class: 'block block--coupon coupon' },
    block.eyebrow?.trim() ? h('p', { class: 'hand coupon__eyebrow' }, block.eyebrow) : null,
    h('h3', { class: 'coupon__title' }, block.title),
    block.description?.trim() ? h('p', { class: 'coupon__description' }, block.description) : null,
    button,
    status,
  );

  function paintRedeemed(): void {
    el.setAttribute('data-redeemed', '');
    button.disabled = true;
    button.textContent = REDEEMED_BUTTON;
    status.textContent = block.redeemedReply?.trim() || DEFAULT_REPLY;
  }

  button.addEventListener('click', () => {
    ctx.answers?.set(id, 'yes');
    paintRedeemed();
    // El botón inhabilitado pierde el foco: pasa al mensaje para que no salga del modal.
    status.focus({ preventScroll: true });
  });

  if (ctx.answers?.get(id) === 'yes') paintRedeemed();
  return el;
});
