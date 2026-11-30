/**
 * Visor ampliado: <dialog> nativo a pantalla completa con flechas, deslizar con el dedo
 * (pointer events), teclado (←/→) y Escape. Al cerrar, el foco vuelve al disparador.
 * Recibe imágenes con `src` ya resuelto (el llamador usa ctx.resolveMedia).
 */
import type { MediaImage } from '../content/types';
import { h } from './dom';
import { icon } from './icons';
import { ui } from './strings';

const SWIPE_MIN_PX = 48;
const CLICK_DRIFT_PX = 10;

/**
 * `trigger` es el elemento al que vuelve el foco al cerrar. Conviene pasarlo (event.currentTarget):
 * en Safari/Firefox de macOS un clic no enfoca los botones y `activeElement` sería <body>.
 */
export function openLightbox(images: MediaImage[], startIndex: number, trigger?: HTMLElement | null): void {
  if (images.length === 0) return;

  const returnTo = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const multiple = images.length > 1;
  let index = Math.max(0, Math.min(images.length - 1, Math.trunc(startIndex) || 0));

  const img = h('img', { class: 'lightbox__img', alt: '', decoding: 'async', draggable: 'false' });
  const caption = h('p', { class: 'hand lightbox__caption' });
  const counter = h('p', { class: 'lightbox__counter', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const stage = h('div', { class: 'lightbox__stage' }, img);

  const closeBtn = h(
    'button',
    { type: 'button', class: 'btn btn--icon lightbox__close', 'aria-label': ui.close, on: { click: () => close() } },
    icon('close'),
  );
  const prevBtn = multiple
    ? h(
        'button',
        {
          type: 'button',
          class: 'btn btn--icon lightbox__nav lightbox__nav--prev',
          'aria-label': ui.prev,
          on: { click: () => step(-1) },
        },
        icon('chevronLeft'),
      )
    : null;
  const nextBtn = multiple
    ? h(
        'button',
        {
          type: 'button',
          class: 'btn btn--icon lightbox__nav lightbox__nav--next',
          'aria-label': ui.next,
          on: { click: () => step(1) },
        },
        icon('chevronRight'),
      )
    : null;

  const dialog = h(
    'dialog',
    // tabindex -1: un clic sobre la foto deja el foco dentro del diálogo y las flechas siguen funcionando.
    { class: 'lightbox', 'aria-label': 'Foto ampliada', tabindex: '-1' },
    stage,
    h('div', { class: 'lightbox__bar' }, caption, multiple ? counter : null),
    closeBtn,
    prevBtn,
    nextBtn,
  );

  function show(i: number): void {
    index = i;
    const image = images[i]!;
    img.src = image.src;
    img.alt = image.alt ?? image.caption ?? '';
    caption.textContent = image.caption ?? '';
    caption.hidden = !image.caption;
    counter.textContent = `${i + 1} / ${images.length}`;
    // aria-disabled (no `disabled`): un botón que se desactiva con el foco lo pierde y el teclado deja de responder.
    prevBtn?.setAttribute('aria-disabled', String(i === 0));
    nextBtn?.setAttribute('aria-disabled', String(i === images.length - 1));
    // Precarga la vecina para que el cambio sea inmediato.
    for (const near of [images[i + 1], images[i - 1]]) if (near) new Image().src = near.src;
  }

  function step(delta: number): void {
    const next = index + delta;
    if (next >= 0 && next < images.length) show(next);
  }

  const native = typeof dialog.showModal === 'function';

  function finish(): void {
    dialog.remove();
    if (returnTo && returnTo.isConnected) returnTo.focus();
  }

  function close(): void {
    if (native) {
      if (dialog.open) dialog.close();
      else finish();
    } else {
      dialog.removeAttribute('open');
      finish();
    }
  }

  // El cierre nativo (Escape) dispara 'close'; ahí se limpia todo.
  dialog.addEventListener('close', finish, { once: true });

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      step(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      step(1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  });

  // Clic en el fondo (fuera de la foto y de los controles) cierra, salvo si fue un arrastre.
  let drift = 0;
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || (event.target === stage && drift <= CLICK_DRIFT_PX)) close();
  });

  // Deslizar con el dedo o el ratón.
  let startX = 0;
  let startY = 0;
  let tracking = false;
  stage.addEventListener('pointerdown', (event) => {
    tracking = true;
    drift = 0;
    startX = event.clientX;
    startY = event.clientY;
  });
  stage.addEventListener('pointerup', (event) => {
    if (!tracking) return;
    tracking = false;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    drift = Math.hypot(dx, dy);
    if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  });
  stage.addEventListener('pointercancel', () => {
    tracking = false;
  });

  show(index);
  document.body.append(dialog);
  if (native) dialog.showModal();
  else dialog.setAttribute('open', '');
  closeBtn.focus();
}
