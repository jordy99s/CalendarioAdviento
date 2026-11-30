import { h } from './dom';
import { icon } from './icons';

export interface ToastOptions {
  /** Segunda línea, más pequeña (por ejemplo el tiempo que falta). */
  detail?: string;
  /** Milisegundos en pantalla. */
  duration?: number;
}

const MAX_VISIBLE = 2;
const LEAVE_MS = 320;

/** Región `role="status"` (anuncio cortés para lectores de pantalla); se crea una sola vez. */
export function ensureToastRegion(): HTMLElement {
  const existing = document.querySelector<HTMLElement>('.toasts');
  if (existing?.isConnected) return existing;
  const region = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'false' });
  document.body.append(region);
  return region;
}

/** Aviso breve con aspecto de nota de papel. Devuelve una función que lo retira antes de tiempo. */
export function showToast(message: string, opts: ToastOptions = {}): () => void {
  const region = ensureToastRegion();
  const toast = h(
    'div',
    { class: 'toast' },
    h('span', { class: 'toast__mark' }, icon('heartFilled', { size: 14 })),
    h(
      'div',
      { class: 'toast__body' },
      h('p', { class: 'toast__text' }, message),
      opts.detail ? h('p', { class: 'toast__detail' }, opts.detail) : null,
    ),
  );

  // Pocos a la vez: el más antiguo se retira.
  const live = region.querySelectorAll('.toast:not(.toast--leaving)');
  for (let i = 0; i <= live.length - MAX_VISIBLE; i++) live[i]?.remove();
  region.append(toast);

  let gone = false;
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;
  const remove = (): void => {
    if (gone) return;
    gone = true;
    clearTimeout(timer);
    toast.classList.add('toast--leaving');
    leaveTimer = setTimeout(() => toast.remove(), LEAVE_MS);
    toast.addEventListener('animationend', () => {
      clearTimeout(leaveTimer);
      toast.remove();
    });
  };
  const timer = setTimeout(remove, opts.duration ?? 4200);
  return remove;
}
