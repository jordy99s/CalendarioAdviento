/**
 * Modal sobre <dialog> nativo. En móvil es una hoja inferior a pantalla completa con
 * desplazamiento interno; Escape y el botón ✕ cierran; mientras está abierto el scroll
 * de la página queda bloqueado y, al cerrar, el foco vuelve al disparador.
 */
import { h } from './dom';
import { icon } from './icons';
import { ui } from './strings';

export interface ModalOptions {
  /** Nombre accesible del diálogo. */
  label: string;
  className?: string;
  /** Contenedor que el llamador puede seguir rellenando (carga, error, sorpresa…). */
  content: HTMLElement;
  onClose?: () => void;
  /** Elemento que recupera el foco al cerrar (por defecto, el que lo tenía al abrir). */
  returnFocus?: HTMLElement | null;
}

export interface ModalHandle {
  close(): void;
  el: HTMLDialogElement;
}

/** Bloquea el scroll de la página mientras quede algún modal abierto. */
function syncScrollLock(): void {
  document.documentElement.classList.toggle('has-modal', document.querySelector('dialog.modal') !== null);
}

export function openModal(opts: ModalOptions): ModalHandle {
  const returnTo = opts.returnFocus ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);

  const closeBtn = h(
    'button',
    { type: 'button', class: 'btn btn--icon modal__close', 'aria-label': ui.close, on: { click: () => close() } },
    icon('close'),
  );
  // El ✕ queda fijo en la hoja y solo el contenido se desplaza.
  const scroller = h('div', { class: 'modal__scroll' }, opts.content);
  const sheet = h('div', { class: 'modal__sheet' }, closeBtn, scroller);
  const dialog = h(
    'dialog',
    { class: opts.className ? `modal ${opts.className}` : 'modal', 'aria-label': opts.label },
    sheet,
  );

  const native = typeof dialog.showModal === 'function';
  let finished = false;

  function finish(): void {
    if (finished) return;
    finished = true;
    dialog.remove();
    syncScrollLock();
    if (returnTo && returnTo.isConnected) returnTo.focus({ preventScroll: true });
    opts.onClose?.();
  }

  function close(): void {
    if (finished) return;
    // No se espera al evento 'close' (el navegador lo encola y puede tardar): se limpia ya.
    if (native && dialog.open) dialog.close();
    else if (!native) dialog.removeAttribute('open');
    finish();
  }

  // Si el navegador lo cierra por su cuenta, el evento 'close' también limpia (finish es idempotente).
  dialog.addEventListener('close', finish);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  });
  // La hoja ocupa el diálogo entero en móvil; en pantallas grandes, tocar fuera de ella cierra.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });

  document.body.append(dialog);
  syncScrollLock();
  if (native) dialog.showModal();
  else dialog.setAttribute('open', '');
  return { close, el: dialog };
}
