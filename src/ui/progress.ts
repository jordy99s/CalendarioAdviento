import { h } from './dom';
import { icon } from './icons';
import { ui } from './strings';

export interface Progress {
  el: HTMLElement;
  update(discovered: number, total: number): void;
}

/**
 * "Has descubierto N de nuestras M sorpresas" y, debajo, una cinta de raso que se va
 * llenando con un corazón en la punta. `role="progressbar"` para lectores de pantalla.
 */
export function createProgress(): Progress {
  const text = h('p', { class: 'progress__text' });
  const fill = h('span', { class: 'progress__fill' });
  const heart = h('span', { class: 'progress__heart' }, icon('heartFilled', { size: 22 }));
  const track = h(
    'div',
    { class: 'progress__track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuenow': 0, 'aria-valuemax': 1 },
    fill,
    heart,
  );
  const el = h('div', { class: 'progress' }, text, track);

  function update(discovered: number, total: number): void {
    const max = Math.max(1, total);
    const n = Math.min(Math.max(0, discovered), max);
    const label = ui.progress(n, total);
    if (text.textContent !== label) text.textContent = label;
    track.setAttribute('aria-valuenow', String(n));
    track.setAttribute('aria-valuemax', String(max));
    track.setAttribute('aria-label', label);
    el.style.setProperty('--progress', String(n / max));
    el.dataset.complete = n >= max ? 'true' : 'false';
  }

  update(0, 1);
  return { el, update };
}
