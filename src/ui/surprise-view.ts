/**
 * La sorpresa ya abierta: encabezado de papelería, bloques y firma. La reutiliza el editor (T11)
 * para su vista previa, así que no depende del modal ni del estado de la app.
 */
import { renderBlocks, type RenderContext } from '../blocks/registry';
import type { CalendarConfig, DayContent } from '../content/types';
import { h } from './dom';
import { icon } from './icons';
import { ui } from './strings';

export interface SurpriseViewOptions {
  config: CalendarConfig;
  isFinal: boolean;
  ctx: RenderContext;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const SWAGS = 3;
const SCALE = 1.5; // px por unidad del viewBox (100 × 24 → alto 36 px)

/** Guirnalda dorada: tres tramos de hilo con corazones en el centro de cada uno y estrellitas en las grapas. */
function garland(): HTMLElement {
  const wire = document.createElementNS(SVG_NS, 'svg');
  wire.setAttribute('class', 'surprise__garland-wire');
  wire.setAttribute('viewBox', '0 0 100 24');
  wire.setAttribute('preserveAspectRatio', 'none');
  wire.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  const seg = 100 / SWAGS;
  let d = 'M0 2';
  for (let s = 0; s < SWAGS; s++) d += ` Q${(s * seg + seg / 2).toFixed(2)} 20 ${((s + 1) * seg).toFixed(2)} 2`;
  path.setAttribute('d', d);
  wire.append(path);

  const wrap = h('div', { class: 'surprise__garland', 'aria-hidden': 'true' }, wire);
  const hang = (kind: 'heart' | 'star', u: number, y: number, i: number): void => {
    const piece = h(
      'span',
      { class: `surprise__charm surprise__charm--${kind}` },
      icon(kind === 'heart' ? 'heartFilled' : 'star', { size: kind === 'heart' ? 18 : 15 }),
    );
    piece.style.cssText = `left:${(u * 100).toFixed(2)}%;top:${(y * SCALE).toFixed(1)}px;--i:${i}`;
    wrap.append(piece);
  };
  for (let s = 0; s < SWAGS; s++) hang('heart', (s + 0.5) / SWAGS, 11, s * 2);
  for (let s = 1; s < SWAGS; s++) hang('star', s / SWAGS, 2, s * 2 - 1);
  return wrap;
}

export function renderSurprise(day: DayContent, opts: SurpriseViewOptions): HTMLElement {
  const { config, isFinal, ctx } = opts;

  const head = h(
    'header',
    { class: 'surprise__head' },
    h('p', { class: 'surprise__day num foil-text' }, ui.dayLabel(day.day)),
    h('h2', { class: 'surprise__title' }, day.title),
    day.subtitle ? h('p', { class: 'subtitle surprise__subtitle' }, day.subtitle) : null,
    h('div', { class: 'rule', role: 'presentation' }, icon('heartFilled', { size: 14 })),
  );

  const el = h(
    'article',
    { class: isFinal ? 'surprise surprise--final' : 'surprise', tabindex: '-1' },
    isFinal
      ? h(
          'div',
          { class: 'surprise__christmas' },
          garland(),
          h('p', { class: 'surprise__merry' }, config.messages.christmas),
        )
      : null,
    head,
    h('div', { class: 'surprise__blocks' }, renderBlocks(day.blocks, ctx)),
    h('footer', { class: 'surprise__foot' }, h('p', { class: 'hand surprise__signature' }, day.signature || config.signature)),
  );
  return el;
}
