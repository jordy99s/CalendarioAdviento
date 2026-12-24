/**
 * Bloque "pregunta": dos botones (Sí / No) y la respuesta queda guardada en su dispositivo.
 * Todo el texto del contenido entra por `h()` como texto; el único marcado que se parsea son las
 * ilustraciones constantes de `question-art.ts` (con <template>, igual que `ui/icons.ts`).
 */
import { DEFAULT_ANSWER_ID, isAnswerId } from '../content/answer-id';
import { h } from '../ui/dom';
import { prefersReducedMotion } from '../ui/theme';
import { fail, registerBlock } from './core';
import { CHECK, FLAKE, HEART, SPRIG, TREE, VIEWBOX } from './question-art';

type Answer = 'yes' | 'no';

const DEFAULT_YES = '¡Sí!';
const DEFAULT_NO = 'No';
const SAVED_TEXT = 'Tu respuesta quedó guardada';
const CHANGE_TEXT = 'Cambiar mi respuesta';

const BURST_PARTICLES = 18;
/** La animación dura 1,6 s + hasta 0,25 s de retraso. */
const BURST_CLEANUP_MS = 2000;

/** Distingue entre varias copias del bloque en la misma página (editor + app, o dos renders). */
let renders = 0;

export function art(markup: string, viewBox: string = VIEWBOX.icon): SVGElement {
  const tpl = document.createElement('template');
  tpl.innerHTML = `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false">${markup}</svg>`;
  return tpl.content.firstElementChild as SVGElement;
}

/** Sin ráfaga si el sistema pide menos movimiento o ella redujo los efectos. */
function motionAllowed(): boolean {
  return !prefersReducedMotion() && document.documentElement.dataset.effects !== 'off';
}

registerBlock('question', (block, ctx) => {
  if (typeof block.question !== 'string' || block.question.trim() === '') fail('Pregunta vacía');
  const rawId = block.id;
  if (rawId !== undefined && rawId !== null && !isAnswerId(rawId)) fail('Identificador de pregunta no válido');
  const id = rawId ?? DEFAULT_ANSWER_ID;
  const headingId = `ask-q-${ctx.day}-${id}-${++renders}`;

  const labels: Record<Answer, string> = {
    yes: block.yesLabel?.trim() || DEFAULT_YES,
    no: block.noLabel?.trim() || DEFAULT_NO,
  };
  const replies: Record<Answer, string> = {
    yes: block.yesReply?.trim() ?? '',
    no: block.noReply?.trim() ?? '',
  };

  let current: Answer | null = ctx.answers?.get(id) ?? null;
  let burstTimer: ReturnType<typeof setTimeout> | undefined;
  let particles: HTMLElement[] = [];

  const option = (value: Answer): HTMLButtonElement =>
    h(
      'button',
      { type: 'button', class: `ask__opt ask__opt--${value}`, 'aria-pressed': 'false', 'data-value': value },
      art(value === 'yes' ? TREE : FLAKE),
      h('span', { class: 'ask__label' }, labels[value]),
      h('span', { class: 'ask__tick', 'aria-hidden': 'true' }, art(CHECK)),
    );
  const yes = option('yes');
  const no = option('no');
  const buttons: Record<Answer, HTMLButtonElement> = { yes, no };

  const msg = h('p', { class: 'ask__msg', 'aria-live': 'polite' });
  const change = h('button', { type: 'button', class: 'ask__change' }, CHANGE_TEXT);
  const heart = art(HEART, VIEWBOX.heart);
  heart.classList.add('ask__heart');
  const body = h('div', {}, h('p', { class: 'ask__saved' }, heart, SAVED_TEXT, change));
  // Mientras no hay respuesta la parte de abajo está plegada: que tampoco reciba foco ni la lea un lector de pantalla.
  const reply = h('div', { class: 'ask__reply', inert: true }, body);

  const el = h(
    'section',
    { class: 'block block--question ask' },
    h('span', { class: 'ask__sprig', 'aria-hidden': 'true' }, art(SPRIG, VIEWBOX.sprig)),
    block.eyebrow?.trim() ? h('p', { class: 'hand ask__eyebrow' }, block.eyebrow) : null,
    h('h3', { class: 'ask__q', id: headingId }, block.question),
    h('div', { class: 'ask__options', role: 'group', 'aria-labelledby': headingId }, yes, no),
    reply,
  );

  function clearBurst(): void {
    if (burstTimer !== undefined) clearTimeout(burstTimer);
    burstTimer = undefined;
    for (const p of particles) p.remove();
    particles = [];
  }

  function burst(): void {
    clearBurst();
    for (let i = 0; i < BURST_PARTICLES; i++) {
      const isHeart = i % 3 !== 0;
      const p = h('span', { class: `ask__burst ask__burst--${isHeart ? 'heart' : 'flake'}`, 'aria-hidden': 'true' }, isHeart ? '♥' : '❄');
      p.style.setProperty('--x', `${10 + Math.random() * 80}%`);
      p.style.setProperty('--dx', `${((Math.random() - 0.5) * 120).toFixed(0)}px`);
      p.style.setProperty('--r', `${((Math.random() - 0.5) * 120).toFixed(0)}deg`);
      p.style.setProperty('--s', `${(14 + Math.random() * 14).toFixed(0)}px`);
      p.style.setProperty('animation-delay', `${(Math.random() * 0.25).toFixed(2)}s`);
      particles.push(p);
      el.append(p);
    }
    // Un solo temporizador por ráfaga: limpia aunque el bloque ya se haya separado del documento.
    burstTimer = setTimeout(clearBurst, BURST_CLEANUP_MS);
  }

  /** Pinta el estado; no toca el almacenamiento ni anima. */
  function paint(value: Answer | null): void {
    current = value;
    for (const key of ['yes', 'no'] as const) buttons[key].setAttribute('aria-pressed', String(key === value));
    const text = value ? replies[value] : '';
    if (text) {
      msg.textContent = text;
      if (!msg.isConnected) body.prepend(msg);
    } else {
      msg.remove();
      msg.textContent = '';
    }
    if (value) {
      el.setAttribute('data-answered', '');
      reply.removeAttribute('inert');
    } else {
      el.removeAttribute('data-answered');
      reply.setAttribute('inert', '');
    }
  }

  function choose(value: Answer): void {
    if (current === value) return;
    ctx.answers?.set(id, value);
    paint(value);
    if (value === 'yes' && motionAllowed()) burst();
  }

  yes.addEventListener('click', () => choose('yes'));
  no.addEventListener('click', () => choose('no'));
  change.addEventListener('click', () => {
    ctx.answers?.set(id, null);
    clearBurst();
    paint(null);
    yes.focus();
  });

  paint(current);
  return el;
});
