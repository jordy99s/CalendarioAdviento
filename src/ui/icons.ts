/**
 * Iconos en línea (viewBox 24, trazo redondeado de 1.6, color = currentColor).
 * Son constantes propias del proyecto: se parsean con <template>, nunca con datos externos.
 */
const svg = (body: string, extra = ''): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false"${extra}>${body}</svg>`;

const FILLED = ' style="fill:currentColor"';
const HEART_PATH =
  'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z';
const NOTE =
  '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>';

export const icons = {
  lock: svg(
    '<rect x="5" y="11" width="14" height="9.5" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.6" r="1.1" fill="currentColor" stroke="none"/>',
  ),
  heart: svg(`<path d="${HEART_PATH}"/>`),
  heartFilled: svg(`<path d="${HEART_PATH}"/>`, FILLED),
  sparkle: svg(
    '<path d="M11 3c.6 4.7 2.5 6.6 7.2 7.2-4.7.6-6.6 2.5-7.2 7.2-.6-4.7-2.5-6.6-7.2-7.2C8.5 9.6 10.4 7.7 11 3z"/><path d="M18.5 15.5c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5z"/>',
    FILLED,
  ),
  envelope: svg('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3.5 7.5 12 13.5l8.5-6"/>'),
  gift: svg(
    '<rect x="3.5" y="8.5" width="17" height="4.5" rx="1.2"/><path d="M5 13v7h14v-7M12 8.5V20"/><path d="M12 8.5C9 8.5 7.5 7.3 7.5 5.9a2 2 0 0 1 2-1.9c1.6 0 2.5 1.8 2.5 4.5zM12 8.5c3 0 4.5-1.2 4.5-2.6a2 2 0 0 0-2-1.9c-1.6 0-2.5 1.8-2.5 4.5z"/>',
  ),
  music: svg(NOTE),
  musicOff: svg(`${NOTE}<path d="M3 3l18 18"/>`),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  chevronLeft: svg('<path d="M14.5 5.5 8 12l6.5 6.5"/>'),
  chevronRight: svg('<path d="M9.5 5.5 16 12l-6.5 6.5"/>'),
  play: svg('<path d="M8 5.5v13l11-6.5z"/>', FILLED),
  album: svg(
    '<rect x="4" y="3.5" width="16" height="17" rx="2.2"/><rect x="7.5" y="7" width="9" height="7" rx="1"/><path d="M9.5 17.3h5"/>',
  ),
  calendar: svg('<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'),
  star: svg('<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.8L12 16.8l-5.3 2.8 1.1-5.8L3.5 9.7l5.9-.8z"/>'),
  pen: svg('<path d="m4 20 .9-3.9L16.3 4.7a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L7.9 19.1z"/><path d="m14 7 3 3"/>'),
} as const;

export type IconName = keyof typeof icons;

export function icon(name: IconName, opts: { size?: number; label?: string } = {}): SVGElement {
  const size = opts.size ?? 24;
  const tpl = document.createElement('template');
  tpl.innerHTML = icons[name];
  const el = tpl.content.firstElementChild as SVGElement;
  el.setAttribute('width', String(size));
  el.setAttribute('height', String(size));
  el.classList.add('icon');
  if (opts.label) {
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', opts.label);
  } else {
    el.setAttribute('aria-hidden', 'true');
  }
  return el;
}
